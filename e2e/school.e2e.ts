import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { sameTuple } from '../src/shared/protocol-v3.generated.ts';
import { isDeepStrictEqual } from 'node:util';
import { captureArtifacts, networkEvents } from './helpers.ts';
import { connectSchool, controlSchool, localState, openSchoolForm, receiptProjection, relay, until, popupEnabled, protectedValues } from './school-helpers.ts';

test('QUICKLOGIN-02 restores a deleted ticket once then automatically replaces the revoked school session', { timeout: 240_000, tags: ['school-revoked-ticket'] }, async ({ app }) => {
  const { popup, context, cookies } = await connectSchool(app, 'school-revoked-ticket');
  const initial = await localState(popup);
  const originalTgc = cookies.find(cookie => cookie.name === 'SOURCEID_TGC')!.value;
  await controlSchool({ expire: true, deleteRejectedTgc: true, holdLogin: true, clearEvents: true });
  const page = await openSchoolForm(context, 'revoked-ticket');
  await until(async () => ({ ...(await controlSchool()), local: await localState(popup) }), value => {
    if (value.local.loginRecovery?.failed) throw new Error('Cached ticket rejection stopped automatic fresh-session recovery');
    return value.events.some(event => event.kind === 'code_accepted');
  });
  const held = await localState(popup);
  expect(held.loginRecovery?.stage).toBe('refreshing');
  expect(held.loginRecovery?.appliedExportId).toBe(null);
  expect(held.schoolAccess).toBe('login_form_seen');
  const events = (await controlSchool()).events;
  expect(events.filter(event => event.kind === 'rejected_tgc_deleted').length >= 2).toBe(true);
  expect(events.filter(event => event.kind === 'password_submitted').length).toBe(1);
  await controlSchool({ holdLogin: false });
  await page.getByRole('heading', { name: '已进入学校合成业务', exact: true }).waitFor({ timeout: 120_000 });
  const recovered = await until(() => localState(popup), state => state.localWriteState === 'ready' && !state.pendingAck);
  expect(recovered.receipt!.sessionVersion > initial.receipt!.sessionVersion).toBe(true);
  const currentTgc = await popup.evaluate(() => chrome.cookies.get({ url: 'https://sso.cqu.edu.cn/', name: 'SOURCEID_TGC' }));
  expect(!!currentTgc && currentTgc.value !== originalTgc).toBe(true);
  await captureArtifacts('revoked-ticket-auto-recovered', [page, popup]);
});

test('QUICKLOGIN-02 real binding/container cookies reach a school business page and server receipt', { timeout: 240_000, tags: ['school-cookie-ack'] }, async ({ app }) => {
  const { popup, context, settings, identity, cookies } = await connectSchool(app, 'school-success');
  const initial = await localState(popup);
  await popup.getByRole('heading', { name: '已就绪', exact: true }).waitFor();
  expect(cookies.some(cookie => ['outside_domain', 'expired_probe'].includes(cookie.name))).toBe(false);
  expect(cookies.some(cookie => cookie.name === 'SOURCEID_TGC' && cookie.hostOnly && cookie.httpOnly && cookie.secure && cookie.session && cookie.path === '/')).toBe(true);
  expect(cookies.some(cookie => cookie.name === 'path_cookie' && cookie.path === '/quicklogin-business' && !cookie.session && cookie.sameSite === 'strict' && cookie.expirationDate! > Date.now() / 1000)).toBe(true);
  expect(cookies.some(cookie => cookie.name === 'domain_cookie' && cookie.domain === '.sso.cqu.edu.cn' && !cookie.hostOnly && !cookie.session)).toBe(true);
  await controlSchool({ expire: true, holdLogin: true, clearEvents: true });
  const page = await openSchoolForm(context, 'fresh-ack');
  let loads = 1;
  page.on('framenavigated', frame => { if (frame === page.mainFrame()) loads++; });
  await until(() => localState(popup), state => state.schoolAccess === 'login_form_seen' && !!state.loginRecovery);
  await until(async () => ({ ...(await controlSchool()), failed: (await localState(popup)).loginRecovery?.failed }), value => {
    if (value.failed) throw new Error('Recovery navigated an old session before a fresh school login completed');
    return value.events.some(event => event.kind === 'code_accepted');
  });
  await page.getByRole('status').waitFor();
  expect((await page.getByRole('status').innerText()).includes('已就绪')).toBe(false);
  expect(await popup.getByRole('heading', { name: '已就绪', exact: true }).count()).toBe(0);
  expect(loads).toBe(1);
  const waiting = await localState(popup);
  expect(sameTuple(waiting.loginRecovery!.rejectedTuple, initial.receipt)).toBe(true);
  expect(waiting.loginRecovery!.appliedExportId).toBe(null);
  expect(waiting.loginRecovery!.acknowledgedExportId ?? null).toBe(null);
  expect(waiting.pendingAck).toBe(false);
  expect(waiting.receipt === null || waiting.receipt.exportId === initial.receipt!.exportId).toBe(true);
  await relay({ path: 'receipts', hold: true });
  await controlSchool({ holdLogin: false });
  await until(() => relay(), value => value.heldResponses > 0);
  const written = await localState(popup);
  expect(written.pendingAck).toBe(true);
  expect(written.localWriteState).toBe('ready');
  expect(sameTuple(written.receipt, initial.receipt)).toBe(false);
  expect(written.receipt?.result).toBe('applied');
  expect(written.loginRecovery!.appliedExportId).toBe(written.receipt!.exportId);
  expect(written.loginRecovery!.acknowledgedExportId ?? null).toBe(null);
  await popup.getByText('浏览器同步已完成，正在确认结果，请稍候。', { exact: true }).waitFor({ timeout: 10_000 });
  await page.getByRole('status').getByText('正在确认结果', { exact: false }).waitFor({ timeout: 10_000 });
  expect(loads).toBe(1);
  const beforeNavigationCookies = await popup.evaluate(() => chrome.cookies.getAll({ domain: 'sso.cqu.edu.cn' }));
  const overview = await settings.evaluate(async () => (await (await fetch('/api/v1/cqu/quicklogin/overview')).json()).data);
  expect(overview.devices[0].reportedLocal.receipt.exportId === written.receipt!.exportId).toBe(true);
  expect(overview.devices[0].reportedLocal.acknowledgedAt > 0).toBe(true);
  // Release the receipt and hold the next reconcile atomically. Otherwise a
  // popup poll can restore the cloud cookies while the test captures screenshots.
  await relay({ path: 'reconcile', hold: true });
  await page.getByRole('heading', { name: '已进入学校合成业务', exact: true }).waitFor({ timeout: 120_000 });
  const schoolCookies = await popup.evaluate(() => chrome.cookies.getAll({ domain: 'sso.cqu.edu.cn' }));
  const current = await until(() => localState(popup), state => !state.pendingAck);
  const server = await receiptProjection(identity.userId);
  expect(server.devices.length).toBe(1);
  expect(server.devices[0]?.deviceId).toBe(current.deviceId);
  expect(loads).toBe(2);
  await captureArtifacts('school-business-and-ack', [page, popup]);
  // The next enabled sync must repair every rotated value, including auxiliary cookies.
  await protectedValues(schoolCookies.map(cookie => cookie.value).filter(Boolean));
  for (const name of ['path_cookie', 'domain_cookie']) {
    const before = beforeNavigationCookies.find(cookie => cookie.name === name)!;
    const after = schoolCookies.find(cookie => cookie.name === name)!;
    expect(after.expirationDate! > before.expirationDate!).toBe(true);
    if (name === 'path_cookie') {
      expect(after.value !== before.value).toBe(true);
      expect(after.sameSite).toBe('lax');
    } else {
      expect(isDeepStrictEqual({ ...after, expirationDate: undefined }, { ...before, expirationDate: undefined })).toBe(true);
    }
  }
  const requestSession = schoolCookies.find(cookie => cookie.name === 'SESSION')!;
  expect(requestSession.value !== beforeNavigationCookies.find(cookie => cookie.name === 'SESSION')!.value).toBe(true);
  expect(requestSession.sameSite).toBe('strict');
  expect(isDeepStrictEqual(schoolCookies.find(cookie => cookie.name === 'SOURCEID_TGC'),
    beforeNavigationCookies.find(cookie => cookie.name === 'SOURCEID_TGC'))).toBe(true);
  const operationsBefore = await networkEvents();
  await relay({ hold: false });
  await until(async () => {
    await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'CHECK_STATE' }));
    return localState(popup);
  }, state => !!state.receipt && state.receipt.exportId !== written.receipt!.exportId && !state.pendingAck);
  // CHECK_STATE acknowledges immediately. The next real reconciliation can
  // start only after the previous sync finishes; hold its response so final
  // readbacks cannot race a continuation. Release the gate before testing disable.
  await relay({ path: 'reconcile', hold: true, once: true });
  await until(async () => {
    await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'CHECK_STATE' }));
    return relay();
  }, state => state.heldResponses === 1);
  const operationsAfter = await networkEvents();
  for (const operation of ['/exports', '/receipts']) {
    expect(operationsAfter.filter(event => event.path.endsWith(operation)).length)
      .toBe(operationsBefore.filter(event => event.path.endsWith(operation)).length + 1);
  }
  const checked = await localState(popup);
  expect(checked.localWriteState).toBe('ready');
  expect(checked.receipt?.result).toBe('applied');
  expect((checked.receipt?.verifiedAt ?? 0) > 0).toBe(true);
  expect(checked.receipt?.exportId).not.toBe(written.receipt!.exportId);
  expect(checked.receipt?.sessionVersion).toBe(written.receipt!.sessionVersion);
  expect(checked.pendingAck).toBe(false);
  expect(isDeepStrictEqual(checked.managed, current.managed)).toBe(true);
  const checkedCookies = await popup.evaluate(() => chrome.cookies.getAll({ domain: 'sso.cqu.edu.cn' }));
  expect(checkedCookies.length === beforeNavigationCookies.length && beforeNavigationCookies.every(cookie =>
    checkedCookies.some(checkedCookie => isDeepStrictEqual(cookie, checkedCookie)))).toBe(true);
  await popup.getByRole('heading', { name: '已就绪', exact: true }).waitFor();
  expect(loads).toBe(2);
  await captureArtifacts('school-renewed-cookie-ownership', [page, popup]);
  await relay({ hold: false });
  await popupEnabled(popup, false);
  const remainingCookies = await popup.evaluate(() => chrome.cookies.getAll({ domain: 'sso.cqu.edu.cn' }));
  expect(remainingCookies.some(cookie => ['path_cookie', 'domain_cookie', 'SESSION'].includes(cookie.name))).toBe(false);
  expect(remainingCookies.some(cookie => cookie.name === 'SOURCEID_TGC')).toBe(false);
});

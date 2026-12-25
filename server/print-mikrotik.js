/**
 * Generates a single copy-pasteable RouterOS v6.49.23 installer script
 * that preserves any existing PPP profile on-up/on-down scripts (e.g. Telegram).
 *
 * Usage: node server/print-mikrotik.js <domain-or-url> <router-token>
 */

function toRouterOsString(code) {
  return `"${code
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\$/g, '\\$')
    .replace(/\r?\n/g, '\\r\\n')}"`;
}

export function buildMikrotikInstaller({ baseUrl, routerToken }) {
  const cleanBase = String(baseUrl || 'https://monitorwifi.DOMAIN_ANDA').replace(/\/+$/, '');
  const fullBase = cleanBase.startsWith('http://') || cleanBase.startsWith('https://')
    ? cleanBase
    : `https://${cleanBase}`;
  const token = String(routerToken || 'TOKEN_RAHASIA_ANDA');

  const hookUp = [
    '# Monitor RTRW on-up',
    `:local mrUrl "${fullBase}/api/mikrotik/event"`,
    `:local mrTok "${token}"`,
    ':local mrIp ($"remote-address")',
    ':local mrJson ("{\\"secret\\":\\"" . $user . "\\",\\"status\\":\\"online\\",\\"ip\\":\\"" . $mrIp . "\\"}")',
    ':do { /tool fetch url=$mrUrl http-method=post http-header-field=("Content-Type: application/json,X-Router-Token: " . $mrTok) http-data=$mrJson check-certificate=no output=none } on-error={}',
  ].join('\n');

  const hookDown = [
    '# Monitor RTRW on-down',
    `:local mrUrl "${fullBase}/api/mikrotik/event"`,
    `:local mrTok "${token}"`,
    ':local mrIp ($"remote-address")',
    ':local mrJson ("{\\"secret\\":\\"" . $user . "\\",\\"status\\":\\"offline\\",\\"ip\\":\\"" . $mrIp . "\\"}")',
    ':do { /tool fetch url=$mrUrl http-method=post http-header-field=("Content-Type: application/json,X-Router-Token: " . $mrTok) http-data=$mrJson check-certificate=no output=none } on-error={}',
  ].join('\n');

  const syncScript = [
    '# Monitor RTRW sync-scheduler',
    `:local mrUrl "${fullBase}/api/mikrotik/sync"`,
    `:local mrTok "${token}"`,
    ':local rName [/system identity get name]',
    ':local rVer [/system resource get version]',
    ':local rUp [/system resource get uptime]',
    ':local rCpu [/system resource get cpu-load]',
    ':local rFreeMem ([/system resource get free-memory] / 1048576)',
    ':local rTotalMem ([/system resource get total-memory] / 1048576)',
    ':local secretsCsv ""',
    ':foreach s in=[/ppp secret find where disabled=no] do={',
    '  :local u [/ppp secret get $s name]',
    '  :local p [/ppp secret get $s profile]',
    '  :if ([:len $secretsCsv] > 0) do={ :set secretsCsv ($secretsCsv . ";") }',
    '  :set secretsCsv ($secretsCsv . $u . "|" . $p)',
    '}',
    ':local activeCsv ""',
    ':foreach a in=[/ppp active find] do={',
    '  :local u [/ppp active get $a name]',
    '  :local ip [/ppp active get $a address]',
    '  :local up [/ppp active get $a uptime]',
    '  :if ([:len $activeCsv] > 0) do={ :set activeCsv ($activeCsv . ";") }',
    '  :set activeCsv ($activeCsv . $u . "|" . $ip . "|" . $up)',
    '}',
    ':local payload ("{\\"router\\":{\\"name\\":\\"" . $rName . "\\",\\"version\\":\\"" . $rVer . "\\",\\"uptime\\":\\"" . $rUp . "\\",\\"cpu\\":" . $rCpu . ",\\"freeRamMb\\":" . $rFreeMem . ",\\"totalRamMb\\":" . $rTotalMem . "},\\"secretsCsv\\":\\"" . $secretsCsv . "\\",\\"activeCsv\\":\\"" . $activeCsv . "\\"}")',
    ':do { /tool fetch url=$mrUrl http-method=post http-header-field=("Content-Type: application/json,X-Router-Token: " . $mrTok) http-data=$payload check-certificate=no output=none } on-error={ :log warning "Monitor RTRW sync gagal kirim ke server" }',
  ].join('\n');

  return [
    '# === MONITOR RTRW AUTO-INSTALLER (RouterOS v6.49+) ===',
    '# Copy semua baris ini (termasuk tanda { dan }) lalu paste di Winbox -> New Terminal.',
    '{',
    ':local mrSyncSrc ' + toRouterOsString(syncScript),
    ':if ([:len [/system script find where name="sync-monitor-rtrw"]] > 0) do={',
    '  /system script set [find where name="sync-monitor-rtrw"] source=$mrSyncSrc',
    '} else={',
    '  /system script add name="sync-monitor-rtrw" policy=read,write,test,policy source=$mrSyncSrc',
    '}',
    '',
    ':if ([:len [/system scheduler find where name="monitor-rtrw-sync"]] > 0) do={',
    '  /system scheduler set [find where name="monitor-rtrw-sync"] interval=00:01:00 on-event="/system script run sync-monitor-rtrw" disabled=no',
    '} else={',
    '  /system scheduler add name="monitor-rtrw-sync" interval=00:01:00 on-event="/system script run sync-monitor-rtrw" start-time=startup',
    '}',
    '',
    ':local mrHookUp ' + toRouterOsString(hookUp),
    ':local mrHookDown ' + toRouterOsString(hookDown),
    ':foreach p in=[/ppp profile find] do={',
    '  :local oldUp [/ppp profile get $p on-up]',
    '  :local mrPosUp [:find $oldUp "# Monitor RTRW"]',
    '  :if ([:typeof $mrPosUp] != "nil") do={ :set oldUp [:pick $oldUp 0 $mrPosUp] }',
    '  :while (([:len $oldUp] > 0) && (([:pick $oldUp ([:len $oldUp] - 1) [:len $oldUp]] = "\\n") || ([:pick $oldUp ([:len $oldUp] - 1) [:len $oldUp]] = "\\r"))) do={',
    '    :set oldUp [:pick $oldUp 0 ([:len $oldUp] - 1)]',
    '  }',
    '  :local nextUp $mrHookUp',
    '  :if ([:len $oldUp] > 0) do={ :set nextUp ($oldUp . "\\r\\n" . $mrHookUp) }',
    '  /ppp profile set $p on-up=$nextUp',
    '',
    '  :local oldDown [/ppp profile get $p on-down]',
    '  :local mrPosDown [:find $oldDown "# Monitor RTRW"]',
    '  :if ([:typeof $mrPosDown] != "nil") do={ :set oldDown [:pick $oldDown 0 $mrPosDown] }',
    '  :while (([:len $oldDown] > 0) && (([:pick $oldDown ([:len $oldDown] - 1) [:len $oldDown]] = "\\n") || ([:pick $oldDown ([:len $oldDown] - 1) [:len $oldDown]] = "\\r"))) do={',
    '    :set oldDown [:pick $oldDown 0 ([:len $oldDown] - 1)]',
    '  }',
    '  :local nextDown $mrHookDown',
    '  :if ([:len $oldDown] > 0) do={ :set nextDown ($oldDown . "\\r\\n" . $mrHookDown) }',
    '  /ppp profile set $p on-down=$nextDown',
    '}',
    '',
    '/system script run sync-monitor-rtrw',
    ':put "Monitor RTRW berhasil dipasang dan sync pertama sudah dikirim!"',
    '}',
  ].join('\n');
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());
if (isMain) {
  const [, , domainArg, tokenArg] = process.argv;
  console.log(buildMikrotikInstaller({ baseUrl: domainArg, routerToken: tokenArg }));
}

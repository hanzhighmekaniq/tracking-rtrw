# Script Scheduler Sinkronisasi 1 Menit (RouterOS v6.49.23)
# Pasang di System -> Scripts dengan nama: sync-monitor-rtrw
# Lalu buat System -> Scheduler interval 00:01:00 memanggil: /system script run sync-monitor-rtrw
# Ganti monitorwifi.DOMAIN_ANDA dan TOKEN_RAHASIA_ANDA sesuai .env di server Ubuntu.

:local url "https://monitorwifi.DOMAIN_ANDA/api/mikrotik/sync"
:local token "TOKEN_RAHASIA_ANDA"

:local rName [/system identity get name]
:local rVer [/system resource get version]
:local rUp [/system resource get uptime]
:local rCpu [/system resource get cpu-load]
:local rFreeMem ([/system resource get free-memory] / 1048576)
:local rTotalMem ([/system resource get total-memory] / 1048576)

:local secretsCsv ""
:foreach s in=[/ppp secret find where disabled=no] do={
  :local u [/ppp secret get $s name]
  :local p [/ppp secret get $s profile]
  :if ([:len $secretsCsv] > 0) do={ :set secretsCsv ($secretsCsv . ";") }
  :set secretsCsv ($secretsCsv . $u . "|" . $p)
}

:local activeCsv ""
:foreach a in=[/ppp active find] do={
  :local u [/ppp active get $a name]
  :local ip [/ppp active get $a address]
  :local up [/ppp active get $a uptime]
  :if ([:len $activeCsv] > 0) do={ :set activeCsv ($activeCsv . ";") }
  :set activeCsv ($activeCsv . $u . "|" . $ip . "|" . $up)
}

:local payload ("{\"router\":{\"name\":\"" . $rName . "\",\"version\":\"" . $rVer . "\",\"uptime\":\"" . $rUp . "\",\"cpu\":" . $rCpu . ",\"freeRamMb\":" . $rFreeMem . ",\"totalRamMb\":" . $rTotalMem . "},\"secretsCsv\":\"" . $secretsCsv . "\",\"activeCsv\":\"" . $activeCsv . "\"}")

:do {
  /tool fetch url=$url http-method=post http-header-field=("Content-Type: application/json,X-Router-Token: " . $token) http-data=$payload check-certificate=no output=none
} on-error={
  :log warning "Monitor RTRW sync gagal kirim ke server"
}

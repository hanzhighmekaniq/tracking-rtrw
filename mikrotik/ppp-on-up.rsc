# Script PPP Profile -> On-Up (RouterOS v6.49.23)
# Ganti monitorwifi.DOMAIN_ANDA dan TOKEN_RAHASIA_ANDA sesuai .env di server Ubuntu.

:local url "https://monitorwifi.DOMAIN_ANDA/api/mikrotik/event"
:local token "TOKEN_RAHASIA_ANDA"
:local ip ($"remote-address")
:local payload ("{\"secret\":\"" . $user . "\",\"status\":\"online\",\"ip\":\"" . $ip . "\"}")

:do {
  /tool fetch url=$url http-method=post http-header-field=("Content-Type: application/json,X-Router-Token: " . $token) http-data=$payload check-certificate=no output=none
} on-error={
  :log warning ("Monitor RTRW on-up gagal kirim untuk: " . $user)
}

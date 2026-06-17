$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Net.Http
$http = New-Object System.Net.Http.HttpClient
$http.Timeout = [TimeSpan]::FromSeconds(60)

function Post([string]$path, [object]$body, [string]$token = $null) {
  $url = "http://localhost:3000/api/v1$path"
  $req = New-Object System.Net.Http.HttpRequestMessage([System.Net.Http.HttpMethod]::Post, $url)
  if ($body) {
    $json = $body | ConvertTo-Json -Depth 10 -Compress
    $req.Content = New-Object System.Net.Http.StringContent($json, [System.Text.Encoding]::UTF8, 'application/json')
  }
  if ($token) { $req.Headers.Authorization = New-Object System.Net.Http.Headers.AuthenticationHeaderValue('Bearer', $token) }
  $r = $http.SendAsync($req).Result
  $text = $r.Content.ReadAsStringAsync().Result
  if (-not $r.IsSuccessStatusCode) { throw "POST $path -> $($r.StatusCode): $text" }
  return $text | ConvertFrom-Json
}

function Patch([string]$path, [object]$body, [string]$token) {
  $url = "http://localhost:3000/api/v1$path"
  $req = New-Object System.Net.Http.HttpRequestMessage((New-Object System.Net.Http.HttpMethod('PATCH')), $url)
  if ($body) {
    $json = $body | ConvertTo-Json -Depth 10 -Compress
    $req.Content = New-Object System.Net.Http.StringContent($json, [System.Text.Encoding]::UTF8, 'application/json')
  }
  $req.Headers.Authorization = New-Object System.Net.Http.Headers.AuthenticationHeaderValue('Bearer', $token)
  $r = $http.SendAsync($req).Result
  $text = $r.Content.ReadAsStringAsync().Result
  if (-not $r.IsSuccessStatusCode) { throw "PATCH $path -> $($r.StatusCode): $text" }
  return $text | ConvertFrom-Json
}

function GET([string]$path, [string]$token) {
  $url = "http://localhost:3000/api/v1$path"
  $req = New-Object System.Net.Http.HttpRequestMessage([System.Net.Http.HttpMethod]::Get, $url)
  $req.Headers.Authorization = New-Object System.Net.Http.Headers.AuthenticationHeaderValue('Bearer', $token)
  $r = $http.SendAsync($req).Result
  $text = $r.Content.ReadAsStringAsync().Result
  if (-not $r.IsSuccessStatusCode) { throw "GET $path -> $($r.StatusCode): $text" }
  return $text | ConvertFrom-Json
}

# ---- 1) Login as admin
$login = Post '/auth/login' @{ email='admin@opera.local'; password='Admin1234!' }
$token = $login.data.accessToken
Write-Host "1) Logged in. token len=$($token.Length)"

# ---- 2) Take a default brigade and request type
$types = (GET '/tenants/me/request-types' $token).data
$brigades = (GET '/brigades' $token).data
$typeId = $types[0].id
$brigadeId = ([array]$brigades)[0].id
Write-Host "2) typeId=$typeId, brigadeId=$brigadeId"

# ---- 3) Create a request
$created = (Post '/requests' @{
  title = 'FSM test'
  typeId = $typeId
  priority = 'NORMAL'
  description = 'workflow v2 smoke test'
} $token).data
$rid = $created.id
Write-Host "3) Created: $($created.number), state=$($created.currentStateCode)"

function Cur() { return (GET "/requests/$rid" $token).data.currentStateCode }
function Hist() {
  $r = (GET "/requests/$rid" $token).data
  return $r.history | ForEach-Object { "$($_.fromState) -[$($_.eventCode)]-> $($_.toState)" }
}

# ---- 4) ASSIGN via /assign endpoint -> CREATED -> ASSIGNED
Patch "/requests/$rid/assign" @{ brigadeId = $brigadeId; assigneeIds = @() } $token | Out-Null
Write-Host "4) ASSIGN: $(Cur)"

# ---- 5) ACCEPT
Patch "/requests/$rid/transition" @{ event='ACCEPT' } $token | Out-Null
Write-Host "5) ACCEPT: $(Cur)"

# ---- 6) DEPART
Patch "/requests/$rid/transition" @{ event='DEPART' } $token | Out-Null
Write-Host "6) DEPART: $(Cur)"

# ---- 7) ARRIVE
Patch "/requests/$rid/transition" @{ event='ARRIVE' } $token | Out-Null
Write-Host "7) ARRIVE: $(Cur)"

# ---- 8) START_WORK
Patch "/requests/$rid/transition" @{ event='START_WORK' } $token | Out-Null
Write-Host "8) START_WORK: $(Cur)"

# ---- 9) PAUSE (history state should remember IN_PROGRESS)
Patch "/requests/$rid/transition" @{ event='PAUSE' } $token | Out-Null
$paused = (GET "/requests/$rid" $token).data
Write-Host "9) PAUSE: $($paused.currentStateCode), statePausedFrom=$($paused.statePausedFrom)"

# ---- 10) RESUME -> should return to IN_PROGRESS
Patch "/requests/$rid/transition" @{ event='RESUME' } $token | Out-Null
Write-Host "10) RESUME: $(Cur)"

# ---- 11) WAIT_CLIENT (history again)
Patch "/requests/$rid/transition" @{ event='WAIT_CLIENT' } $token | Out-Null
$wc = (GET "/requests/$rid" $token).data
Write-Host "11) WAIT_CLIENT: $($wc.currentStateCode), pausedFrom=$($wc.statePausedFrom)"

# ---- 12) RESUME back to IN_PROGRESS
Patch "/requests/$rid/transition" @{ event='RESUME' } $token | Out-Null
Write-Host "12) RESUME: $(Cur)"

# ---- 13) /assign while IN_PROGRESS — should change brigade WITHOUT state change
Patch "/requests/$rid/assign" @{ brigadeId=$brigadeId; assigneeIds=@() } $token | Out-Null
Write-Host "13) /assign in IN_PROGRESS (no state change): $(Cur)"

# ---- 14) PAUSE then RESUME_TO_ACCEPTED
Patch "/requests/$rid/transition" @{ event='PAUSE' } $token | Out-Null
Patch "/requests/$rid/transition" @{ event='RESUME_TO_ACCEPTED' } $token | Out-Null
Write-Host "14) PAUSE -> RESUME_TO_ACCEPTED: $(Cur)"

# ---- 15) DEPART -> ARRIVE -> START_WORK -> COMPLETE
Patch "/requests/$rid/transition" @{ event='DEPART' } $token | Out-Null
Patch "/requests/$rid/transition" @{ event='ARRIVE' } $token | Out-Null
Patch "/requests/$rid/transition" @{ event='START_WORK' } $token | Out-Null
Patch "/requests/$rid/transition" @{ event='COMPLETE' } $token | Out-Null
Write-Host "15) COMPLETE: $(Cur)"

# ---- 16) REJECT_RESULT -> back to IN_PROGRESS
Patch "/requests/$rid/transition" @{ event='REJECT_RESULT'; reason='needs more work' } $token | Out-Null
Write-Host "16) REJECT_RESULT: $(Cur)"

# ---- 17) COMPLETE again -> DONE_BY_FIELD
Patch "/requests/$rid/transition" @{ event='COMPLETE' } $token | Out-Null
Write-Host "17) COMPLETE: $(Cur)"

# ---- 18) APPROVE_CLOSE -> CLOSED (final)
Patch "/requests/$rid/transition" @{ event='APPROVE_CLOSE' } $token | Out-Null
$closed = (GET "/requests/$rid" $token).data
Write-Host "18) APPROVE_CLOSE: $($closed.currentStateCode), closedAt=$($closed.closedAt)"

# ---- 19) Try REOPEN — must fail (CLOSED is final now)
try {
  Patch "/requests/$rid/transition" @{ event='REOPEN' } $token | Out-Null
  Write-Host "19) REOPEN UNEXPECTEDLY SUCCEEDED"
} catch {
  Write-Host "19) REOPEN correctly REJECTED"
}

Write-Host ""
Write-Host "FULL HISTORY:"
Hist | ForEach-Object { Write-Host "  $_" }

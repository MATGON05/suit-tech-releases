$ErrorActionPreference = 'Stop'
if (-not (Get-Command tailscale -ErrorAction SilentlyContinue)) {
  Write-Host 'Tailscale CLI não encontrado. Instale/abra o Tailscale neste computador.' -ForegroundColor Red
  exit 1
}
Write-Host 'Configuração atual do Tailscale Serve (será preservada):' -ForegroundColor Cyan
tailscale serve status
Write-Host ''
Write-Host 'Adicionando o gateway móvel legado em HTTPS :8443 -> 127.0.0.1:3219.' -ForegroundColor Cyan
Write-Host 'A rota raiz existente (porta 443 / ponte SUIT TECH AI em 3218) não será redefinida.' -ForegroundColor Green
tailscale serve --bg --https=8443 http://127.0.0.1:3219
Write-Host ''
Write-Host 'Concluído. Confira as rotas com: tailscale serve status' -ForegroundColor Green

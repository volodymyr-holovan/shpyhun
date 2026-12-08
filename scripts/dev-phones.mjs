// Dev server for trying the app on real phones in the same Wi-Fi: HTTPS on port 5443 with a
// self-signed certificate (online play needs WebCrypto, which browsers allow only on HTTPS or
// localhost). The certificate is made once with openssl into the git-ignored .dev-cert/.
// Usage: npm run dev:phones, then open the printed https://<ip>:5443/ on each phone and accept
// the certificate warning.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';

const ips = Object.values(networkInterfaces())
  .flat()
  .filter((a) => a && a.family === 'IPv4' && !a.internal)
  .map((a) => a.address);

const dir = '.dev-cert';
const marker = `${dir}/ips.txt`;
const want = ips.join(',');
const have = existsSync(marker) ? (await import('node:fs')).readFileSync(marker, 'utf8') : '';
if (!existsSync(`${dir}/key.pem`) || have !== want) {
  mkdirSync(dir, { recursive: true });
  const san = ['DNS:localhost', ...ips.map((ip) => `IP:${ip}`)].join(',');
  const r = spawnSync(
    'openssl',
    ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '365', '-subj', '/CN=shpyhun-dev', '-addext', `subjectAltName=${san}`, '-keyout', `${dir}/key.pem`, '-out', `${dir}/cert.pem`],
    { stdio: 'inherit', env: { ...process.env, MSYS_NO_PATHCONV: '1' } },
  );
  if (r.status !== 0) {
    console.error('openssl failed: install it or run from Git Bash.');
    process.exit(1);
  }
  writeFileSync(marker, want);
}

console.log('\nOpen on each phone (same Wi-Fi), accept the certificate warning:');
for (const ip of ips) console.log(`  https://${ip}:5443/`);
console.log('If phones cannot connect, allow Node.js through the Windows firewall for private networks.\n');

const vite = spawn('npx', ['vite'], { stdio: 'inherit', shell: true, env: { ...process.env, DEV_PHONES: '1' } });
vite.on('exit', (code) => process.exit(code ?? 0));

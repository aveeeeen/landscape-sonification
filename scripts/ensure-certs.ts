import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export interface CertPaths {
  caCertPath: string;
  serverKeyPath: string;
  serverCertPath: string;
  ips: string[];
  dnsNames: string[];
}

export function collectLocalNetworkInfo(): { ips: string[]; dnsNames: string[] } {
  const ips = new Set<string>(['127.0.0.1']);
  const interfaces = os.networkInterfaces();

  for (const entries of Object.values(interfaces)) {
    if (!entries) {
      continue;
    }
    for (const entry of entries) {
      if (entry.family === 'IPv4' && !entry.internal) {
        ips.add(entry.address);
      }
    }
  }

  const dnsNames = new Set<string>(['localhost']);
  const host = os.hostname().trim();
  if (host.length > 0) {
    dnsNames.add(host);
    if (!host.endsWith('.local')) {
      dnsNames.add(`${host}.local`);
    }
  }

  return {
    ips: Array.from(ips),
    dnsNames: Array.from(dnsNames),
  };
}

function runOpenSsl(args: string[]): void {
  execFileSync('openssl', args, { stdio: 'pipe' });
}

export function ensureCerts(
  certsDir: string = path.resolve(process.cwd(), 'certs'),
): CertPaths {
  fs.mkdirSync(certsDir, { recursive: true });

  const caKeyPath = path.join(certsDir, 'rootCA.key');
  const caCertPath = path.join(certsDir, 'rootCA.crt');
  const caExtPath = path.join(certsDir, 'rootCA.ext');

  const serverKeyPath = path.join(certsDir, 'server.key');
  const serverCsrPath = path.join(certsDir, 'server.csr');
  const serverExtPath = path.join(certsDir, 'server.ext');
  const serverCertPath = path.join(certsDir, 'server.crt');
  const caSerialPath = path.join(certsDir, 'rootCA.srl');

  if (!fs.existsSync(caKeyPath) || !fs.existsSync(caCertPath)) {
    const caCsrPath = path.join(certsDir, 'rootCA.csr');
    fs.writeFileSync(
      caExtPath,
      [
        'basicConstraints=critical,CA:TRUE',
        'keyUsage=critical,keyCertSign,cRLSign',
        'subjectKeyIdentifier=hash',
      ].join('\n'),
      'utf8',
    );

    runOpenSsl(['genrsa', '-out', caKeyPath, '2048']);
    runOpenSsl([
      'req',
      '-new',
      '-key',
      caKeyPath,
      '-subj',
      '/CN=Tarumi OTO Local CA',
      '-out',
      caCsrPath,
    ]);
    runOpenSsl([
      'x509',
      '-req',
      '-in',
      caCsrPath,
      '-signkey',
      caKeyPath,
      '-out',
      caCertPath,
      '-days',
      '3650',
      '-sha256',
      '-extfile',
      caExtPath,
    ]);

    fs.rmSync(caCsrPath, { force: true });
    fs.rmSync(caExtPath, { force: true });
  }

  if (!fs.existsSync(serverKeyPath)) {
    runOpenSsl(['genrsa', '-out', serverKeyPath, '2048']);
  }

  const { ips, dnsNames } = collectLocalNetworkInfo();
  const sanEntries = [
    ...dnsNames.map((name) => `DNS:${name}`),
    ...ips.map((ip) => `IP:${ip}`),
  ];

  fs.writeFileSync(
    serverExtPath,
    [
      'basicConstraints=CA:FALSE',
      'keyUsage=digitalSignature,keyEncipherment',
      'extendedKeyUsage=serverAuth',
      `subjectAltName=${sanEntries.join(',')}`,
    ].join('\n'),
    'utf8',
  );

  runOpenSsl([
    'req',
    '-new',
    '-key',
    serverKeyPath,
    '-subj',
    '/CN=localhost',
    '-out',
    serverCsrPath,
  ]);

  runOpenSsl([
    'x509',
    '-req',
    '-in',
    serverCsrPath,
    '-CA',
    caCertPath,
    '-CAkey',
    caKeyPath,
    '-CAcreateserial',
    '-out',
    serverCertPath,
    '-days',
    '365',
    '-sha256',
    '-extfile',
    serverExtPath,
  ]);

  fs.rmSync(serverCsrPath, { force: true });
  fs.rmSync(serverExtPath, { force: true });
  fs.rmSync(caSerialPath, { force: true });

  return {
    caCertPath,
    serverKeyPath,
    serverCertPath,
    ips,
    dnsNames,
  };
}

const entryUrl = process.argv[1] ? pathToFileURL(process.argv[1]).href : '';
if (import.meta.url === entryUrl) {
  const result = ensureCerts();
  console.log('Generated local TLS certificates:');
  console.log(`  Root CA : ${result.caCertPath}`);
  console.log(`  Cert    : ${result.serverCertPath}`);
  console.log(`  Key     : ${result.serverKeyPath}`);
  console.log(`  SAN IPs : ${result.ips.join(', ')}`);
  console.log(`  SAN DNS : ${result.dnsNames.join(', ')}`);
}

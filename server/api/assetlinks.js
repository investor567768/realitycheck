// Digital Asset Links: proves the Reality Check Android app (package + signing key) belongs to this domain,
// so wallets can verify the app's identity over Mobile Wallet Adapter. Fallback for the static file.
const LINKS = [
  {
    "relation": [
      "delegate_permission/common.handle_all_urls",
      "delegate_permission/common.get_login_creds"
    ],
    "target": {
      "namespace": "android_app",
      "package_name": "com.chrysolite.realitycheck",
      "sha256_cert_fingerprints": [
        "B1:39:CB:DD:F2:DF:31:FA:B7:BC:05:7D:C3:8E:4A:14:30:78:71:C2:A3:96:5D:00:82:24:3F:9F:92:5E:93:92"
      ]
    }
  }
];

export default function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 's-maxage=3600');
  return res.status(200).send(JSON.stringify(LINKS));
}

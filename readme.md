# 🌩️ Cloudflare Dev Tunnel Provisioner

Automate Cloudflare Tunnel and DNS setup for your team without hardcoding credentials.

## 🛠 Prerequisites
- **Node.js v20.6+** (for native `.env` support)
- **Cloudflare API Token** (Permissions: `Cloudflare Tunnel: Edit`, `DNS: Edit`)

## ⚙️ Configuration
Create a `.env` file in the root directory:

```env
CF_API_TOKEN=your_token_here
CF_ACCOUNT_ID=your_account_id
CF_ZONE_ID=your_zone_id
CF_DOMAIN=companyname.com
```

## 🚀 Usage
Run the script using the native Node environment flag:

```bash
node --env-file=.env setup_dev.js <developername>
```

## 💻 Developer Setup
The script outputs a command for the developer to run on their Mac. It installs `cloudflared` via Homebrew and sets it up as a persistent background service:

```bash
brew install cloudflared && \
sudo cloudflared service install <token>
```

## 📝 Notes
- Uses native `fetch`, so no `npm install` or `node_modules` required.
- Creates a `CNAME` pointing `<name>.<domain>` to the tunnel.
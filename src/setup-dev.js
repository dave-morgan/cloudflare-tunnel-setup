const globalKey = process.env.CF_GLOBAL_KEY?.trim();
const email = process.env.CF_EMAIL?.trim();
const accountId = process.env.CF_ACCOUNT_ID?.trim();
const zoneId = process.env.CF_ZONE_ID?.trim();
const domain = process.env.CF_DOMAIN?.trim();

const headers = {
  "X-Auth-Email": email,
  "X-Auth-Key": globalKey,
  "Content-Type": "application/json",
};

async function cfRequest(url, options = {}) {
  const res = await fetch(url, { ...options, headers });
  const text = await res.text();
  let data;

  try {
    data = JSON.parse(text);
  } catch (e) {
    if (res.ok) return text;
    throw new Error(`Status ${res.status}: ${text || "Empty response"}`);
  }

  if (!data.success) {
    // If we're ordering a cert that already exists, don't crash
    if (data.errors?.[0]?.code === 1433) return { alreadyExists: true }; 
    throw new Error(data.errors?.[0]?.message || JSON.stringify(data.errors));
  }
  return data.result;
}

async function setupDev(devName) {
  const tunnelName = `${devName}-tunnel`;
  const wildcardDNS = `*.${devName}`;
  const wildcardHostname = `*.${devName}.${domain}`;
  const localService = "http://localhost:8080";

  try {
    console.log(`\n🚀 Provisioning Dev Kit for: ${devName.toUpperCase()}`);

    // 1. Tunnel Creation/Retrieval
    let tunnelId, tunnelToken;
    const tunnels = await cfRequest(`https://api.cloudflare.com/client/v4/accounts/${accountId}/cfd_tunnel?name=${tunnelName}&is_deleted=false`);

    if (tunnels?.length > 0) {
      tunnelId = tunnels[0].id;
      tunnelToken = await cfRequest(`https://api.cloudflare.com/client/v4/accounts/${accountId}/cfd_tunnel/${tunnelId}/token`);
      console.log(`- Tunnel exists: ${tunnelId}`);
    } else {
      const newTunnel = await cfRequest(`https://api.cloudflare.com/client/v4/accounts/${accountId}/cfd_tunnel`, {
        method: "POST",
        body: JSON.stringify({ name: tunnelName, config_src: "cloudflare" }),
      });
      tunnelId = newTunnel.id;
      tunnelToken = newTunnel.token;
      console.log(`- New tunnel created.`);
    }

    // 2. Routing Rules
    console.log(`- Mapping ${wildcardHostname} to localhost:8080...`);
    await cfRequest(`https://api.cloudflare.com/client/v4/accounts/${accountId}/cfd_tunnel/${tunnelId}/configurations`, {
      method: "PUT",
      body: JSON.stringify({
        config: {
          ingress: [
            { hostname: wildcardHostname, service: localService },
            { service: "http_status:404" },
          ],
        },
      }),
    });

    // 3. Advanced Edge Certificate (ACM)
    console.log(`- Ordering Edge Certificate for ${wildcardHostname}...`);
    const cert = await cfRequest(`https://api.cloudflare.com/client/v4/zones/${zoneId}/ssl/certificate_packs/order`, {
      method: "POST",
      body: JSON.stringify({
        type: "advanced",
        hosts: [domain, wildcardHostname],
        validation_method: "txt",
        certificate_authority: "lets_encrypt",
        validity_days: 90
      }),
    });
    console.log(cert?.alreadyExists ? "- Certificate already exists." : "- Certificate ordered successfully.");

    // 4. DNS Record
    const dnsRecords = await cfRequest(`https://api.cloudflare.com/client/v4/zones/${zoneId}/dns_records?name=${wildcardHostname}`);
    if (dnsRecords?.length > 0) {
      console.log("- DNS record already present.");
    } else {
      await cfRequest(`https://api.cloudflare.com/client/v4/zones/${zoneId}/dns_records`, {
        method: "POST",
        body: JSON.stringify({
          type: "CNAME",
          name: wildcardDNS,
          content: `${tunnelId}.cfargotunnel.com`,
          proxied: true,
        }),
      });
      console.log("- Wildcard DNS created.");
    }

    console.log(`\n✅ SETUP COMPLETE: ${devName.toUpperCase()}`);
    console.log("-".repeat(45));
    console.log(`brew install cloudflared && \\\nsudo cloudflared service install ${tunnelToken}`);
    console.log("-".repeat(45));

  } catch (err) {
    console.error(`\n❌ ERROR: ${err.message}`);
  }
}

const nameArg = process.argv[2];
if (!nameArg) {
  console.log("Usage: node --env-file=.env setup_dev.js <name>");
} else {
  setupDev(nameArg);
}
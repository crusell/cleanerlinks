import https from "node:https";

const hosts = process.argv.slice(2);
if (!hosts.length) throw Error("Supply one or more Cloudflare hostnames");
for (const host of hosts) {
  if (!/^[a-z0-9.-]+$/i.test(host)) throw Error("Expected a hostname");
  https
    .get(
      {
        host,
        path: "/cdn-cgi/trace",
        minVersion: "TLSv1.3",
        ecdhCurve: "X25519MLKEM768",
        signal: AbortSignal.timeout(10000),
      },
      (res) => {
        res.setEncoding("utf8");
        let body = "";
        res.on("data", (chunk) => {
          body += chunk;
        });
        res.on("end", () => {
          const ok =
            res.statusCode === 200 && /^kex=X25519MLKEM768$/m.test(body);
          console.log(
            host,
            ok ? "TLS 1.3 + X25519MLKEM768" : "Hybrid exchange unconfirmed",
          );
          if (!ok) process.exitCode = 1;
        });
      },
    )
    .on("error", (e) => {
      console.error(host, e.message);
      process.exitCode = 1;
    });
}

# ilanlab.dev

Everything here runs on **weblab**, a small Lenovo box in my room (Ubuntu + Docker + Coolify),
published through a Cloudflare Tunnel with no open router ports. `git push` deploys.

- `site/` - the public page at https://ilanlab.dev (Coolify static app)
- `pulse/` - weblab pulse: a dependency-free host + Docker monitor (Coolify compose app).
  The full dashboard is private (LAN/tailnet only). The internet only reaches `/api/pulse`,
  a small numbers-only snapshot the public page uses.

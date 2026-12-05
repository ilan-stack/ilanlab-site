# ilanlab.dev

Everything here runs on **weblab**, a small Lenovo box in my room (Ubuntu + Docker + Coolify),
published through a Cloudflare Tunnel with no open router ports. `git push` deploys.

- `site/` - the public page at https://ilanlab.dev (Coolify static app)
- `lab/` - "The lab, up close" at https://lab.ilanlab.dev (Coolify static app): a scroll-driven three.js tour of the
  home lab, one device at a time. Built from `~/lab-case/journey` by `~/lab-case/tools/build_dist.py` - don't hand-edit.
- `pulse/` - weblab pulse: a dependency-free host + Docker monitor (Coolify compose app).
  The full dashboard is private (LAN/tailnet only). The internet only reaches `/api/pulse`,
  a small numbers-only snapshot the public page uses.

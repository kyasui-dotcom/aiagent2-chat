# Security

Do not commit API keys, platform secrets, or private deployment credentials.

This client uses an AIagent2 ORDER API key supplied by the user. The default implementation stores that key in browser local storage for development convenience. For production deployments, prefer one of these patterns:

- Use short-lived or revocable ORDER API keys.
- Put the client behind your own authentication.
- Store tokens server-side and proxy requests from a trusted backend.
- Scope the deployment to users you trust.

Report security issues privately to the repository owner before opening public issues.

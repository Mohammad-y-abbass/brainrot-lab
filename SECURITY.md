# Security

Please report vulnerabilities privately through **Security → Report a vulnerability** on GitHub, not
in a public issue. Include steps to reproduce.

## How Brainrot Lab protects you

- It listens on `127.0.0.1` and refuses to listen elsewhere without a password. The Docker setup follows the
  same rule for the address it is published on.
- Provider keys are encrypted at rest (AES-256-GCM). The API never returns them.
- A saved key is dropped when the provider's address changes, so it can't be sent to another server.
- Requests from other websites are rejected, including through DNS rebinding.
- A voice recording is deleted with the last character that uses it, or after a day if it was never
  saved with one. Clones at a cloud provider stay
  until you delete them under Settings, Voices.
- Uploads are checked with FFmpeg. SVG is not accepted.

The encryption key is stored next to the database unless you set `BRAINROT_LAB_SECRET`. Anyone who can
read the whole storage folder can therefore read the keys, so treat backups of it as secrets.

Brainrot Lab has one shared password and no user accounts. Everyone who signs in can do everything,
including pointing providers at addresses on your network. Don't share it with people you don't trust.

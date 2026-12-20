# Third-Party Notices

This project's source code is licensed under the proprietary license in
`LICENSE`. The following third-party components are used by the project and
remain under their own licenses.

## Node.js

The standalone Windows executable releases bundle the Node.js runtime
(v24.19.0). Node.js is distributed under the Node.js license and includes
additional third-party components.

- Upstream license: <https://github.com/nodejs/node/blob/main/LICENSE>
- Bundled license text: [`licenses/Node-LICENSE.txt`](licenses/Node-LICENSE.txt)

## ws

The online server uses the `ws` WebSocket library.

- License: MIT
- Copyright (c) 2011 Einar Otto Stangvik
- Copyright (c) 2013 Arnout Kazemier and contributors
- Copyright (c) 2016 Luigi Pinca and contributors
- Bundled license text: [`licenses/ws-LICENSE.txt`](licenses/ws-LICENSE.txt)

## Development-only dependencies

`jsdom`, `esbuild`, and `postject` are used for tests and release packaging
and are not part of the browser demo. Their own licenses apply to those
packages.

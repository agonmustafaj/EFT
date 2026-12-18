# Elite Feet Training · Source handoff

This archive contains both current projects. Use Node.js 26.13 or compatible.

## local-app
Full Node/Express site with SQLite, registration and waitlist logic, payment integrations, admin dashboard and tests. From this folder run:

    npm ci
    npm test
    npm start

Open http://127.0.0.1:3210 in your browser. Read local-app/README.md for the local-only demo default, configuration, photo credits and production checklist. The database initializes from schema.sql. No existing database is included. Use only fictional details. Keep the demo local.

## hosted-demo
This is the source for the shared preview with Coach Login. It uses a Worker for authentication and stores simulated entries in the visitor's tab. It has no connection to the local database. From this folder run:

    npm run build
    npm run validate

The generated Worker entry is dist/server/index.js. Configure EFT_DEMO_CODE as a private server environment secret for the coach login. The published password is excluded. The hosting manifest identifies the existing preview. Replace its project ID before deploying to a different Site.

Edit pages for HTML, images and styles, src for browser logic and worker/index.js for server behavior. The build regenerates pages/site.js and pages/private/desk.js from src. The editable Three.js source for both projects is local-app/cinema.js and local-app/panels.js. Run npm run build in local-app to rebuild public/scene.js, then copy that bundle to hosted-demo/pages/scene.js if updating the public demo. Font and Three.js licenses for both projects are in local-app.

No live payment credentials, private environment files, session databases, installed dependencies, Git history or previous archives are included.

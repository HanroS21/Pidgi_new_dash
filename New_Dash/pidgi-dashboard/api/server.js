// Starts the Pidgi API.
// Configure with env vars or api/.env: DB_HOST, DB_USER, DB_PASSWORD, DB_NAME, PORT, DASH_USER, DASH_PASSWORD, DASH_SECRET.
const fs = require('fs');
if (fs.existsSync(__dirname + '/.env')) process.loadEnvFile(__dirname + '/.env'); // real env vars win

const { createPool } = require('./db');
const { createApp } = require('./app');

const app = createApp(createPool());
const port = process.env.PORT || 3001;
app.listen(port, () => console.log(`Pidgi API on http://localhost:${port}`));

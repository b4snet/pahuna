import { createApp } from "./app.js";
import { config } from "./config/env.js";

const app = createApp();

app.listen(config.PORT, () => {
  console.log(`PAHUNA API listening on http://localhost:${config.PORT} (${config.NODE_ENV})`);
});

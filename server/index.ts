import { app } from "./app.js";

const PORT = 3001;

app.listen(PORT, () => {
  console.log(`Alpodox API en http://127.0.0.1:${PORT}`);
});

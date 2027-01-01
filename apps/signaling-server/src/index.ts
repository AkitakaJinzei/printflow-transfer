import { service } from "./server.ts";
service().http.listen(Number(process.env.PORT || 3001), () =>
  console.log("Signaling ready"),
);

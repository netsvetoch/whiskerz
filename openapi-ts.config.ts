import { defaultPlugins } from "@hey-api/openapi-ts"

export default {
  input: "openapi.json",
  output: "src/shared/api/autogen",
  plugins: [...defaultPlugins, "@tanstack/react-query"],
}

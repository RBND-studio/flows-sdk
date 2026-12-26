import { writeFile } from "node:fs/promises";

const DOCUMENT_URL = "https://api.flows-cloud.com/docs-json";
const SDK_PATH_PREFIX = "/v2/sdk/";
const SNAPSHOT_URL = new URL("../tests/api-schema.json", import.meta.url);

type JsonObject = Record<string, unknown>;
interface OpenApiDocument {
  openapi: string;
  paths: Record<string, Record<string, { requestBody?: unknown; responses?: unknown }>>;
  components?: Record<string, JsonObject | undefined>;
}

const getRefs = (value: unknown): string[] => {
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, child]) =>
    key === "$ref" && typeof child === "string" ? [child] : getRefs(child),
  );
};

const response = await fetch(DOCUMENT_URL);
if (!response.ok) throw new Error(`${DOCUMENT_URL} answered with ${response.status}`);
const document = (await response.json()) as OpenApiDocument;

// Only the request and response shapes: names, tags and the rest of the API stay out of the file
const paths = Object.fromEntries(
  Object.entries(document.paths)
    .filter(([path]) => path.startsWith(SDK_PATH_PREFIX))
    .map(([path, operations]) => [
      path,
      Object.fromEntries(
        Object.entries(operations)
          .filter(([, { responses }]) => responses)
          .map(([method, { requestBody, responses }]) => [method, { requestBody, responses }]),
      ),
    ]),
);

const components: Record<string, JsonObject> = {};
const addComponents = (value: unknown): void => {
  for (const ref of getRefs(value)) {
    const [, group, name] = /^#\/components\/([^/]+)\/([^/]+)$/.exec(ref) ?? [];
    if (!group || !name) throw new Error(`Unsupported reference ${ref}`);
    if (components[group]?.[name]) continue;
    const component = document.components?.[group]?.[name];
    if (!component) throw new Error(`Missing component ${ref}`);
    (components[group] ??= {})[name] = component;
    addComponents(component);
  }
};
addComponents(paths);

await writeFile(
  SNAPSHOT_URL,
  `${JSON.stringify({ openapi: document.openapi, paths, components }, null, 2)}\n`,
);

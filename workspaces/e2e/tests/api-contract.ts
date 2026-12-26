import { readFile } from "node:fs/promises";
import type { BrowserContext, Page, Request, Route } from "@playwright/test";
import { Ajv2020, type ErrorObject, type ValidateFunction } from "ajv/dist/2020.js";
import apiSchema from "./api-schema.json";

const SDK_PATH_PREFIX = "/v2/sdk/";

export interface ApiMismatch {
  /** Where in the JSON body, for example `blocks[0].survey.questions[1].title` */
  path: string;
  message: string;
}

interface JsonSchema {
  $ref?: string;
  type?: string | string[];
  enum?: unknown[];
  anyOf?: JsonSchema[];
  properties?: Record<string, JsonSchema>;
}

interface Operation {
  requestBody?: object;
  responses: Record<string, { content?: object }>;
}

// Closing every object reports fields that the API doesn't know, which it ignores in a request. UUID
// patterns are left out because the test app uses readable ids like "orgId".
const strictSchema: object = JSON.parse(JSON.stringify(apiSchema), (key, value) => {
  if (key === "pattern" && typeof value === "string") return undefined;
  if (value?.type === "object" && value.properties)
    return { additionalProperties: false, ...value };
  return value;
});

const ajv = new Ajv2020({ allErrors: true, strict: false, validateFormats: false, verbose: true });
ajv.addSchema(strictSchema, "api");

const getValidator = (...location: string[]): ValidateFunction => {
  const pointer = [...location, "content", "application/json", "schema"]
    .map((part) => part.replaceAll("~", "~0").replaceAll("/", "~1"))
    .join("/");
  const validator = ajv.getSchema(`api#/${pointer}`);
  if (!validator) throw new Error(`tests/api-schema.json has no schema at ${pointer}`);
  return validator as ValidateFunction;
};

const endpoints = new Map(
  Object.entries(apiSchema.paths as Record<string, Record<string, Operation>>).flatMap(
    ([path, operations]) =>
      Object.entries(operations).map(([method, { requestBody, responses }]) => {
        const endpoint = `${method.toUpperCase()} ${path}`;
        const status = ["200", "201", "default"].find((key) => responses[key]);
        if (!status) throw new Error(`tests/api-schema.json has no success response: ${endpoint}`);
        return [
          endpoint,
          {
            request: requestBody ? getValidator("paths", path, method, "requestBody") : null,
            response: responses[status]?.content
              ? getValidator("paths", path, method, "responses", status)
              : null,
          },
        ];
      }),
  ),
);

const describeSchema = (schema: JsonSchema | undefined): string => {
  if (schema?.anyOf) return schema.anyOf.map(describeSchema).join(" or ");
  if (schema?.enum) return schema.enum.map((value) => JSON.stringify(value)).join(" or ");
  return [schema?.type ?? schema?.$ref ?? "a value"].flat().join(" or ");
};

const describeValue = (value: unknown): string => {
  const json = JSON.stringify(value) ?? "nothing";
  return json.length > 80 ? `${json.slice(0, 80)}…` : json;
};

const formatPath = (pointer: string, property: string[] = []): string =>
  pointer
    .split("/")
    .slice(1)
    .concat(property)
    .map((part) => (/^\d+$/.test(part) ? `[${part}]` : `.${part}`))
    .join("")
    .replace(/^\./, "") || "body";

const toMismatch = (error: ErrorObject): ApiMismatch => {
  const { instancePath, keyword, params, message, data } = error;
  const schema = error.parentSchema as JsonSchema;
  if (keyword === "required") {
    const name = params.missingProperty as string;
    return {
      path: formatPath(instancePath, [name]),
      message: `is missing, expected ${describeSchema(schema.properties?.[name])}`,
    };
  }
  if (keyword === "additionalProperties") {
    return {
      path: formatPath(instancePath, [params.additionalProperty as string]),
      message: `is not in the API, expected only ${Object.keys(schema.properties ?? {}).join(", ")}`,
    };
  }
  const expected =
    keyword === "type" || keyword === "enum" ? `expected ${describeSchema(schema)}` : message;
  return { path: formatPath(instancePath), message: `${expected}, got ${describeValue(data)}` };
};

const validate = (validator: ValidateFunction | null, text: string): ApiMismatch[] => {
  if (!validator)
    return text ? [{ path: "body", message: `expected no body, got ${describeValue(text)}` }] : [];
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return [{ path: "body", message: `expected JSON, got ${describeValue(text)}` }];
  }
  if (validator(body)) return [];
  const errors = validator.errors ?? [];
  // A mistake inside an "object or null" also fails as "expected null", which says nothing about it
  const causes = errors.filter(
    ({ keyword, params }) => keyword !== "anyOf" && !(keyword === "type" && params.type === "null"),
  );
  return (causes.length ? causes : errors).map(toMismatch);
};

/**
 * @param endpoint - Method and path, for example `POST /v2/sdk/blocks`
 * @param side - Which body `text` is
 * @param text - The body as it is sent
 */
export const checkApiBody = (
  endpoint: string,
  side: "request" | "response",
  text: string,
): ApiMismatch[] => {
  const validators = endpoints.get(endpoint);
  if (!validators) return [{ path: "url", message: "is not an endpoint of the API" }];
  return validate(validators[side], text);
};

type FulfillOptions = NonNullable<Parameters<Route["fulfill"]>[0]>;

const getFulfilledText = async (options: FulfillOptions): Promise<string> => {
  if (options.json !== undefined) return JSON.stringify(options.json);
  if (options.body !== undefined) return options.body.toString();
  if (options.path) return readFile(options.path, "utf8");
  return (await options.response?.text()) ?? "";
};

const getSdkEndpoint = (request: Request): string | null => {
  const { pathname } = new URL(request.url());
  if (!pathname.startsWith(SDK_PATH_PREFIX) || request.method() === "OPTIONS") return null;
  return `${request.method()} ${pathname}`;
};

type RouteHandler = (route: Route, request: Request) => unknown;

/**
 * Compares every `/v2/sdk/*` request of the SDK and every mocked success response with the API's
 * schema and passes the mismatches to `report`.
 */
export const watchApi = (
  context: BrowserContext,
  report: (source: string, mismatches: ApiMismatch[]) => void,
): void => {
  const checkedRequests = new WeakSet<Request>();

  const checkFulfill = (route: Route, endpoint: string): void => {
    const fulfill = route.fulfill.bind(route);
    route.fulfill = async (options = {}) => {
      checkedRequests.add(route.request());
      const status = options.status ?? options.response?.status() ?? 200;
      if (status >= 200 && status < 300) {
        const text = await getFulfilledText(options);
        report(`${endpoint} response`, checkApiBody(endpoint, "response", text));
      }
      await fulfill(options);
    };
  };

  // `unroute` finds a mock by its handler, so each handler always gets the same wrapper. Playwright
  // calls it with the wrapper when it disposes a route.
  const wrappers = new WeakMap<RouteHandler, RouteHandler>();
  const wrapHandler = (handler: RouteHandler): RouteHandler => {
    const wrapper: RouteHandler =
      wrappers.get(handler) ??
      ((route, request) => {
        const endpoint = getSdkEndpoint(request);
        if (endpoint) checkFulfill(route, endpoint);
        return handler(route, request);
      });
    wrappers.set(handler, wrapper).set(wrapper, wrapper);
    return wrapper;
  };

  const watchRoutes = (target: BrowserContext | Page): void => {
    const route = target.route.bind(target) as Page["route"];
    const unroute = target.unroute.bind(target) as Page["unroute"];
    target.route = (url, handler, options) => route(url, wrapHandler(handler), options);
    target.unroute = (url, handler) => unroute(url, handler && wrapHandler(handler));
  };
  watchRoutes(context);
  context.pages().forEach(watchRoutes);
  context.on("page", watchRoutes);

  context.on("request", (request) => {
    const endpoint = getSdkEndpoint(request);
    if (endpoint)
      report(`${endpoint} request`, checkApiBody(endpoint, "request", request.postData() ?? ""));
  });

  // A success without `fulfill` comes from a server, the real API or one passed as `apiUrl`
  context.on("response", (response) => {
    const endpoint = getSdkEndpoint(response.request());
    if (endpoint && response.ok() && !checkedRequests.has(response.request()))
      report(`${endpoint} response`, [
        { path: "body", message: "comes from a server, mock it with page.route or context.route" },
      ]);
  });
};

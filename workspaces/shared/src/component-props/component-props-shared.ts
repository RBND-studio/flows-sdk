import { template } from "../template";
import type { Action, PropertyMeta, UserProperties } from "../types";
import { getSafeUrl } from "../url";

export const createActionBase = ({
  propMeta,
  userProperties,
}: {
  propMeta: PropertyMeta & { type: "action" };
  userProperties: UserProperties;
}): Action => {
  const actionValue = propMeta.value;

  const propValue: Action = {
    label: template(actionValue.label, userProperties),
    openInNew: actionValue.openInNew,
  };
  if (actionValue.url !== undefined) {
    // Sanitize after templating, user properties can be part of the URL
    const url = getSafeUrl(template(actionValue.url, userProperties));
    if (url !== undefined) propValue.url = url;
  }

  return propValue;
};

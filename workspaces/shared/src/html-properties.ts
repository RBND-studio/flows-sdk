/**
 * Properties that the built-in components render as HTML, by component type. Array items are
 * matched without their index: `items.title` is the title of every checklist item. Survey questions
 * aren't in the block data, `questions.title` is the title of every question. Keep in sync with the
 * HTML sinks in `js-components` and `react-components`: the API doesn't say which fields are HTML.
 */
const HTML_PROPERTIES = new Map<string, readonly string[]>([
  ["BasicsV2Card", ["body"]],
  ["BasicsV2Hint", ["body"]],
  ["BasicsV2Modal", ["body"]],
  ["BasicsV2Tooltip", ["body"]],
  [
    "BasicsV2FloatingChecklist",
    ["popupTitle", "popupDescription", "items.title", "items.description"],
  ],
  ["BasicsV2SurveyPopover", ["questions.title", "questions.description"]],
]);

export const isHtmlProperty = (componentType: string | undefined, path: string): boolean =>
  componentType !== undefined && (HTML_PROPERTIES.get(componentType)?.includes(path) ?? false);

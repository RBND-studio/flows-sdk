export type ApiSurveyQuestionOption = {
  id: string;
  label: string;
};

export type QuestionType =
  | "freeform"
  | "single-choice"
  | "multiple-choice"
  | "rating"
  | "link"
  | "end-screen";

export type ApiSurveyQuestion = {
  id: string;
  type: QuestionType;

  title: string;
  description: string;
  lowerBoundLabel?: string | null;
  upperBoundLabel?: string | null;
  otherLabel?: string | null;
  linkLabel?: string | null;
  url?: string | null;
  textPlaceholder?: string | null;

  optional: boolean;
  shuffleOptions?: boolean | null;
  otherOption?: boolean | null;
  displayType?: string | null;
  minValue?: number | null;
  maxValue?: number | null;
  openInNew?: boolean | null;
  options?: ApiSurveyQuestionOption[] | null;
};

export type ApiSurvey = {
  id: string;
  /**
   * @deprecated Use blockStateId on Block instead, this will be removed in the future
   */
  blockStateId?: string | null;
  questions: ApiSurveyQuestion[];
};

// POST /v2/sdk/survey

export type ApiSurveyQuestionAnswer = {
  questionId: string;
  textResponse?: string;
  clickedLink?: boolean;
  otherSelected?: boolean;
  optionIds?: string[];
};

export type ApiSurveyAnswer = {
  userId: string;
  environment: string;
  organizationId: string;
  signature: string | undefined;
  surveyId: string;
  blockStateId: string;
  questions: ApiSurveyQuestionAnswer[];
  url: string;
};

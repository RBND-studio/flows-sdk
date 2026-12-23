import { createComponentProps } from "./component-props";
import { template } from "../template";
import { isHtmlProperty } from "../html-properties";
import { getSafeUrl } from "../url";
import type { Block, ComponentProps, SurveyComponentProps, UserProperties } from "../types";
import type { QuestionState } from "./survey-state";
import { SurveyState } from "./survey-state";
import type { ExitNodeCb, SetStateMemory, SubmitSurvey } from "./component-props-types";
import type { ApiSurveyQuestionAnswer } from "../types/api-survey";
import type {
  QuestionBase,
  RatingDisplayType,
  Survey,
  SurveyQuestion,
  SurveyQuestionType,
} from "../types/survey";
import { shuffle } from "es-toolkit";
import { log } from "../log";

const shuffleArray = <T>(options: T[], doShuffle?: boolean): T[] => {
  if (!doShuffle) return options;
  return shuffle(options);
};

const getDisplayType = (displayType?: string): RatingDisplayType => {
  if (!displayType?.trim()) return "numbers";
  return displayType as RatingDisplayType;
};

// Rating scales have a few options, a huge range from Flows would render millions of buttons
const MAX_RATING_OPTIONS = 100;

const getRatingBound = (value: unknown, fallback: number): number | undefined => {
  if (value === undefined || value === null) return fallback;
  return typeof value === "number" && Number.isSafeInteger(value) ? value : undefined;
};

/**
 * Returns the bounds of a rating question, `1` to `5` by default, with at most 100 options. A
 * missing bound gets its default. When a bound is invalid or the bounds are reversed, both get
 * their defaults, so the question always has options.
 */
export const getRatingBounds = (
  minValue: unknown,
  maxValue: unknown,
): { minValue: number; maxValue: number } => {
  const min = getRatingBound(minValue, 1);
  const max = getRatingBound(maxValue, 5);
  if (min === undefined || max === undefined || max < min) return { minValue: 1, maxValue: 5 };
  return { minValue: min, maxValue: Math.min(max, min + MAX_RATING_OPTIONS - 1) };
};

export const createSurveyComponentProps = (props: {
  block: Block;
  removeBlock: (blockId: string) => void;
  exitNodeCb: ExitNodeCb;
  setStateMemory: SetStateMemory;
  userProperties: UserProperties;
  freeOrg: boolean;
  submitSurvey: SubmitSurvey;
}): SurveyComponentProps<object> | null => {
  const { block } = props;

  const { survey, blockStateId } = block;
  if (!survey) return null;

  const baseProps = createComponentProps(props) as ComponentProps<{
    cancel: () => void;
    complete: () => void;
  }>;

  const handleSubmit = async (): Promise<void> => {
    if (!blockStateId) {
      log.error(
        "Cannot submit survey without block state, make sure the user is active in the survey block before submitting.",
      );
      return;
    }

    const surveyState = SurveyState.getInstance(blockStateId, {
      questionsLength: survey.questions.length,
    });

    await props.submitSurvey({
      surveyId: survey.id,
      blockStateId: blockStateId,
      questions: Object.entries(surveyState.questions)
        .map(([questionId, questionState]): ApiSurveyQuestionAnswer | null => {
          const question = survey.questions.find((q) => q.id === questionId);
          if (!question) return null;

          if (question.type === "freeform") {
            const textResponse = questionState.textResponse?.trim();
            if (!textResponse) return null;
            return { questionId, textResponse };
          }

          if (question.type === "link") {
            if (!questionState.clickedLink) return null;
            return { questionId, clickedLink: questionState.clickedLink };
          }

          if (question.type === "rating") {
            const textResponse = questionState.textResponse?.trim();
            if (!textResponse) return null;
            return { questionId, textResponse };
          }

          if (question.type === "single-choice" || question.type === "multiple-choice") {
            if (!questionState.optionIds?.length && !questionState.otherSelected) return null;

            const answer: ApiSurveyQuestionAnswer = {
              questionId,
              optionIds: questionState.optionIds ?? [],
            };
            if (question.otherOption) {
              answer.otherSelected = questionState.otherSelected ?? false;
              answer.textResponse = questionState.textResponse ?? "";
            }
            return answer;
          }

          return null;
        })
        .filter((answer): answer is ApiSurveyQuestionAnswer => answer !== null),
    });

    surveyState.deleteInstance();
  };

  // When blockStateId is null, the survey block is part of block-state property and doesn't have a block state yet
  // As a result all of the survey methods will be no-ops
  const surveyState = blockStateId
    ? SurveyState.getInstance(blockStateId, {
        questionsLength: survey.questions.length,
      })
    : null;

  const questions = survey.questions.map((question): SurveyQuestion | null => {
    const questionBase: QuestionBase<SurveyQuestionType> = {
      id: question.id,
      title: template(question.title, props.userProperties, {
        html: isHtmlProperty(block.componentType, "questions.title"),
      }),
      description: template(question.description, props.userProperties, {
        html: isHtmlProperty(block.componentType, "questions.description"),
      }),
      type: question.type as SurveyQuestionType,
      optional: question.optional,
    };

    if (questionBase.type === "freeform") {
      return {
        ...questionBase,
        type: "freeform",
        placeholder: template(question.textPlaceholder ?? "", props.userProperties),
        setValue: (value) => surveyState?.updateQuestion(question.id, { textResponse: value }),
        getValue: () => surveyState?.getQuestionValue(question.id),
      };
    }
    if (questionBase.type === "rating") {
      return {
        ...questionBase,
        type: "rating",
        displayType: getDisplayType(question.displayType),
        ...getRatingBounds(question.minValue, question.maxValue),
        lowerBoundLabel: template(question.lowerBoundLabel ?? "", props.userProperties),
        upperBoundLabel: template(question.upperBoundLabel ?? "", props.userProperties),
        setValue: (value) => surveyState?.updateQuestion(question.id, { textResponse: value }),
        getValue: () => surveyState?.getQuestionValue(question.id),
      };
    }
    if (questionBase.type === "single-choice") {
      return {
        ...questionBase,
        type: "single-choice",
        otherOption: question.otherOption ?? false,
        otherLabel: template(question.otherLabel ?? "", props.userProperties),

        options: shuffleArray(question.options ?? [], question.shuffleOptions ?? false).map(
          (option) => ({
            id: option.id,
            label: template(option.label, props.userProperties),
          }),
        ),
        getSelectedOptionIds: () => surveyState?.getQuestionOptionIds(question.id) ?? [],
        setSelectedOptionIds: (optionIds) =>
          surveyState?.updateQuestion(question.id, {
            optionIds: optionIds,
            otherSelected: false,
            textResponse: undefined,
          }),
        setValue: (value) => surveyState?.updateQuestion(question.id, { textResponse: value }),
        getValue: () => surveyState?.getQuestionValue(question.id),
        setOtherSelected: (selected) => {
          const update: Partial<QuestionState> = { otherSelected: selected, optionIds: [] };
          if (!selected) update.textResponse = undefined;
          surveyState?.updateQuestion(question.id, update);
        },
        getOtherSelected: () => surveyState?.getOtherSelected(question.id) ?? false,
      };
    }
    if (questionBase.type === "multiple-choice") {
      return {
        ...questionBase,
        type: "multiple-choice",
        otherOption: question.otherOption ?? false,
        otherLabel: template(question.otherLabel ?? "", props.userProperties),

        options: shuffleArray(question.options ?? [], question.shuffleOptions ?? false).map(
          (option) => ({
            id: option.id,
            label: template(option.label, props.userProperties),
          }),
        ),
        getSelectedOptionIds: () => surveyState?.getQuestionOptionIds(question.id) ?? [],
        setSelectedOptionIds: (optionIds) =>
          surveyState?.updateQuestion(question.id, {
            optionIds: optionIds,
          }),
        getValue: () => surveyState?.getQuestionValue(question.id),
        setValue: (value) => surveyState?.updateQuestion(question.id, { textResponse: value }),
        setOtherSelected: (selected) => {
          const update: Partial<QuestionState> = { otherSelected: selected };
          if (!selected) update.textResponse = undefined;
          surveyState?.updateQuestion(question.id, update);
        },
        getOtherSelected: () => surveyState?.getOtherSelected(question.id) ?? false,
      };
    }
    if (questionBase.type === "link") {
      return {
        ...questionBase,
        type: "link",
        url: getSafeUrl(template(question.url ?? "", props.userProperties)) ?? "",
        openInNew: question.openInNew ?? false,
        linkLabel: template(question.linkLabel ?? "", props.userProperties),
        setClicked: () => surveyState?.updateQuestion(question.id, { clickedLink: true }),
      };
    }
    if (questionBase.type === "end-screen") {
      return {
        ...questionBase,
        type: "end-screen",
        url: getSafeUrl(template(question.url ?? "", props.userProperties)) ?? "",
        openInNew: question.openInNew ?? false,
        linkLabel: template(question.linkLabel ?? "", props.userProperties),
      };
    }

    return null;
  });

  const filteredQuestions = questions.filter((q): q is SurveyQuestion => q !== null);

  const surveyProp: Survey = {
    questions: filteredQuestions,
    getCurrentQuestionIndex: () => surveyState?.questionIndex ?? 0,
    nextQuestion: () => {
      const newIndex = surveyState?.nextQuestion() ?? 0;
      const newQuestion = filteredQuestions.at(newIndex);

      if (newQuestion?.type === "end-screen") {
        void handleSubmit();
      }

      return newIndex;
    },
    previousQuestion: () => {
      const newIndex = surveyState?.previousQuestion() ?? 0;
      return newIndex;
    },
    submit: handleSubmit,
  };

  return {
    ...baseProps,
    survey: surveyProp,
  };
};

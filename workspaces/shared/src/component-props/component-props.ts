import { mapValues } from "es-toolkit";
import { type ComponentProps, type Block, type StateMemory, type UserProperties } from "../types";
import { template } from "../template";
import type { ExitNodeCb, SetStateMemory } from "./component-props-types";
import { checkActionUrls, createActionBase, setBlockProperty } from "./component-props-shared";

interface CreateComponentProps {
  block: Block;
  removeBlock: (blockId: string) => void;
  exitNodeCb: ExitNodeCb;
  setStateMemory: SetStateMemory;
  userProperties: UserProperties;
  freeOrg: boolean;
}

export const createComponentProps = (props: CreateComponentProps): ComponentProps<object> =>
  checkActionUrls(createUncheckedProps(props));

const createUncheckedProps = (props: CreateComponentProps): ComponentProps<object> => {
  const { block, exitNodeCb, removeBlock, setStateMemory } = props;

  // TODO: remove this function when backend stops sending f__exit_nodes in favor of propertyMeta
  const processExitNodes = ({
    properties,
    parentKey,
  }: {
    properties: Record<string, unknown>;
    parentKey?: string;
  }): Record<string, unknown> => {
    const _data = { ...properties };

    // Add exit node methods
    delete _data.f__exit_nodes;
    (properties.f__exit_nodes as string[] | undefined)?.forEach((exitNode) => {
      const cb = (): Promise<void> =>
        exitNodeCb({
          key: [parentKey, exitNode].filter((x) => x !== undefined).join("."),
          blockId: block.id,
        });
      _data[exitNode] = cb;
    });

    // Recursively process nested objects
    Object.entries(properties).forEach(([key, value]) => {
      if (Array.isArray(value)) {
        _data[key] = value.map((item: Record<string, unknown>, index) => {
          if (typeof item === "object") {
            return processExitNodes({
              properties: item,
              parentKey: [parentKey, key, index].filter((x) => x !== undefined).join("."),
            });
          }

          return item;
        });
      }
    });

    return _data;
  };

  const dataWithExitNodes = processExitNodes({ properties: block.data });

  const processData = ({ value, parentKey }: { value: unknown; parentKey: string }): unknown => {
    if (typeof value === "string") {
      return template(value, props.userProperties);
    }

    if (Array.isArray(value)) {
      return value.map((item: unknown, index) => {
        if (item && typeof item === "object") {
          return mapValues(item as Record<string, unknown>, (v, key) => {
            const childParentKey = [parentKey, index, key].join(".");
            return processData({
              value: v,
              parentKey: childParentKey,
            });
          });
        }
        return item;
      });
    }

    return value;
  };

  const data = mapValues(dataWithExitNodes, (value, key) => {
    return processData({ value, parentKey: key });
  });

  for (const propMeta of block.propertyMeta ?? []) {
    if (propMeta.type === "state-memory") {
      const stateMemoryValue: StateMemory = {
        value: propMeta.value,
        setValue: (value: boolean) => {
          void setStateMemory({ key: propMeta.key, value, blockId: block.id });
        },
        triggers: propMeta.triggers ?? [],
      };
      setBlockProperty(data, propMeta.key, stateMemoryValue);
    }
    if (propMeta.type === "block-state") {
      const blockStateProps = createUncheckedProps({
        ...props,
        block: propMeta.value,
      });
      setBlockProperty(data, propMeta.key, blockStateProps);
    }
    if (propMeta.type === "action") {
      const propValue = createActionBase({ propMeta, userProperties: props.userProperties });

      const exitNode = propMeta.value.exitNode;
      // A block trigger isn't an exit node, it starts another block
      const isExit = typeof exitNode === "string" && block.exitNodes.includes(exitNode);
      propValue.isExit = isExit;
      if (exitNode) {
        propValue.callAction = () => {
          if (isExit) removeBlock(block.id);
          return exitNodeCb({ key: exitNode, blockId: block.id });
        };
      }

      setBlockProperty(data, propMeta.key, propValue);
    }
  }

  const methods = block.exitNodes.reduce<Record<string, () => Promise<void>>>((acc, exitNode) => {
    const cb = (): Promise<void> => {
      removeBlock(block.id);
      return exitNodeCb({ key: exitNode, blockId: block.id });
    };
    acc[exitNode] = cb;
    return acc;
  }, {});

  const flowsProperties = {
    id: block.id,
    key: block.key,
    workflowId: block.workflowId,
    componentLibraryName: block.componentLibraryName,
    freeOrg: props.freeOrg,
  };
  const componentProps = { __flows: flowsProperties, ...data, ...methods };
  // Block data can't replace it, and it stays the first key
  componentProps.__flows = flowsProperties;
  return componentProps;
};

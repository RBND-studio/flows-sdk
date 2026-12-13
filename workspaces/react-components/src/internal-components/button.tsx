import { getSafeUrl } from "@flows/react";
import {
  isInternalLink,
  NEW_TAB_LINK_REL,
  type ButtonSize,
  type ButtonVariant,
} from "@flows/shared";
import { clsx } from "clsx";
import { type FC, type ReactNode } from "react";

interface Props {
  className?: string;
  children?: ReactNode;
  onClick?: () => void;
  variant: ButtonVariant;
  size?: ButtonSize;
  href?: string;
  target?: "_blank";
  disabled?: boolean;
}

export const Button: FC<Props> = ({
  className: classNameProp,
  variant,
  size = "default",
  disabled,
  href: hrefProp,
  target,
  onClick,
  children,
}) => {
  const className = clsx(
    "flows_basicsV2_button",
    `flows_basicsV2_button_${variant}`,
    `flows_basicsV2_button_size_${size}`,
    disabled && "flows_basicsV2_button_disabled",
    classNameProp,
  );

  const href = getSafeUrl(hrefProp);

  const LinkComponent = window.__flows_LinkComponent;
  if (
    LinkComponent &&
    typeof LinkComponent === "function" &&
    href &&
    isInternalLink(href, target)
  ) {
    return (
      <LinkComponent href={href} className={className} onClick={onClick}>
        {children}
      </LinkComponent>
    );
  }

  if (href) {
    return (
      <a
        className={className}
        href={href}
        target={target}
        rel={target === "_blank" ? NEW_TAB_LINK_REL : undefined}
        onClick={onClick}
      >
        {children}
      </a>
    );
  }

  return (
    <button type="button" disabled={disabled} className={className} onClick={onClick}>
      {children}
    </button>
  );
};

export type ClassNameValue = string | false | null | undefined;

/** Join optional class names without emitting false, null, or undefined. */
export function cn(...classNames: ClassNameValue[]): string {
  return classNames
    .filter(
      (className): className is string =>
        typeof className === "string" && className.length > 0,
    )
    .join(" ");
}

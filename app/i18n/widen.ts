export type Widen<T> = T extends string
  ? string
  : T extends number
    ? number
    : T extends boolean
      ? boolean
      : T extends (...args: infer Args) => infer Result
        ? (...args: Args) => Widen<Result>
        : T extends readonly unknown[]
          ? { -readonly [Key in keyof T]: Widen<T[Key]> }
          : T extends object
            ? { [Key in keyof T]: Widen<T[Key]> }
            : T;

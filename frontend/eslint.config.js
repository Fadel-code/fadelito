import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";

export default tseslint.config(
  { ignores: ["dist", "node_modules", "src/components/ui/**"] },
  ...tseslint.configs.recommended,
  {
    files: ["src/**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/no-unused-vars": "warn",
      "no-console": ["warn", { allow: ["error", "warn"] }],
      "no-empty": "error",
      "@typescript-eslint/no-unused-expressions": "warn",
      "max-lines": ["warn", { max: 400, skipComments: true }],
      "no-warning-comments": ["warn", { terms: ["todo", "fixme", "hack", "xxx"] }],
    },
  },
);

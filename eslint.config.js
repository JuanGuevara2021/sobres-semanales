import js from "@eslint/js";
import globals from "globals";
import react from "eslint-plugin-react";
import hooks from "eslint-plugin-react-hooks";

/* Pocas reglas: solo las que atrapan errores que tiran la app (variables que no
   existen, hooks mal puestos), no de estilo. */
export default [
  {
    files: ["src/**/*.{js,jsx}"],
    languageOptions: { globals: globals.browser, parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { react, "react-hooks": hooks },
    rules: {
      ...js.configs.recommended.rules,
      "react/jsx-uses-vars": "error",
      "react/jsx-uses-react": "error",
      "react/jsx-no-undef": "error",
      "react/jsx-key": "error",
      "react-hooks/rules-of-hooks": "error",
      "no-unused-vars": "warn",
      "no-empty": "off",
    },
  },
];

/** The SDK's stylesheets, bundled as text (build.ts) for its Shadow DOMs. */
declare module '*.css' {
  const text: string;
  export default text;
}

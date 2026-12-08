import { deployment } from './deployment';

export function checkSettings(): void {
  try {
    deployment();
  } catch (error) {
    // A throw alone leaves Next.js listening and answering nothing but errors.
    console.error(
      'PayBridge checkout app: a deployment setting is not a URL.',
      error,
    );
    process.exit(1);
  }
}

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import ts from 'typescript';

// Static isolation check (ADR 0006): Organization isolation is enforced in the
// application, so every repository method that touches Organization data must
// take an explicit Organization scope as its first parameter. A repository
// that forgets it would leak data between Organizations, so the build fails.
// The scope also names a Mode (ADR 0011), and `modelessScopeUses` fails the
// build when a query filters by the Organization but not by the Mode.

const SRC = join(import.meta.dirname, '..');
const PRISMA_ADAPTER = 'payment-core/infrastructure/prisma/';

function repositoryFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === 'generated' ? [] : repositoryFiles(path);
    }
    return entry.name.endsWith('.repository.ts') ? [path] : [];
  });
}

/**
 * `file#Class.method` for every public repository method, and
 * `file#function` for every exported function, whose first parameter is not
 * named `scope`.
 */
export function unscopedRepositoryMembers(
  sources: readonly { path: string; text: string }[],
): string[] {
  const offenders: string[] = [];
  for (const { path, text } of sources) {
    const file = ts.createSourceFile(path, text, ts.ScriptTarget.ES2023, true);
    const firstParameterIsScope = (
      parameters: ts.NodeArray<ts.ParameterDeclaration>,
    ): boolean => parameters[0]?.name.getText(file) === 'scope';

    for (const statement of file.statements) {
      if (ts.isClassDeclaration(statement) && statement.name) {
        for (const member of statement.members) {
          if (!ts.isMethodDeclaration(member)) continue;
          const modifiers = ts.getModifiers(member) ?? [];
          const isPrivate = modifiers.some(
            (m) =>
              m.kind === ts.SyntaxKind.PrivateKeyword ||
              m.kind === ts.SyntaxKind.ProtectedKeyword,
          );
          if (isPrivate || ts.isPrivateIdentifier(member.name)) continue;
          if (!firstParameterIsScope(member.parameters)) {
            offenders.push(
              `${path}#${statement.name.text}.${member.name.getText(file)}`,
            );
          }
        }
      } else if (
        ts.isFunctionDeclaration(statement) &&
        statement.name &&
        ts
          .getModifiers(statement)
          ?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) &&
        !firstParameterIsScope(statement.parameters)
      ) {
        offenders.push(`${path}#${statement.name.text}`);
      }
    }
  }
  return offenders;
}

/**
 * Mode isolation (ADR 0011): every Mode-owned table has `organization_id`
 * and `mode`, and a scope names both. Taking a scope first is not enough: a
 * repository must filter by the scope's Mode too. Lists, as `file:line` or
 * `file#Class.method`:
 * - an object literal with an `organizationId` property and no `mode` one (a
 *   `where` or `data` on the Organization alone; spread `scopeWhere(scope)`
 *   or `scopeData(scope)` instead);
 * - `scope.organizationId` used anywhere but such an object literal with a
 *   `mode` (the Organization handed on without its Mode);
 * - a public method with a body that takes a scope and never uses it.
 */
export function modelessScopeUses(
  sources: readonly { path: string; text: string }[],
): string[] {
  const offenders: string[] = [];
  for (const { path, text } of sources) {
    const file = ts.createSourceFile(path, text, ts.ScriptTarget.ES2023, true);
    const lineOf = (node: ts.Node) =>
      file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;
    const propertyName = (p: ts.ObjectLiteralElementLike) =>
      p.name && !ts.isComputedPropertyName(p.name)
        ? p.name.getText(file)
        : undefined;
    const hasMode = (literal: ts.ObjectLiteralExpression) =>
      literal.properties.some((p) => propertyName(p) === 'mode');

    const visit = (node: ts.Node): void => {
      if (ts.isObjectLiteralExpression(node) && !hasMode(node)) {
        const organization = node.properties.find(
          (p) =>
            propertyName(p) === 'organizationId' &&
            !(
              ts.isPropertyAssignment(p) &&
              p.initializer.kind === ts.SyntaxKind.TrueKeyword
            ),
        );
        if (organization) {
          offenders.push(
            `${path}:${lineOf(organization)} organizationId without mode`,
          );
        }
      }
      if (
        ts.isPropertyAccessExpression(node) &&
        node.expression.getText(file) === 'scope' &&
        node.name.text === 'organizationId'
      ) {
        const property = node.parent;
        const literal = property?.parent;
        const inLiteralWithMode =
          ts.isPropertyAssignment(property) &&
          literal !== undefined &&
          ts.isObjectLiteralExpression(literal) &&
          hasMode(literal);
        // An organizationId property without mode is already reported above.
        const reportedAbove =
          ts.isPropertyAssignment(property) &&
          property.name.getText(file) === 'organizationId';
        if (!inLiteralWithMode && !reportedAbove) {
          offenders.push(
            `${path}:${lineOf(node)} scope.organizationId without mode`,
          );
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(file);

    for (const statement of file.statements) {
      if (!ts.isClassDeclaration(statement) || !statement.name) continue;
      for (const member of statement.members) {
        if (!ts.isMethodDeclaration(member) || !member.body) continue;
        if (member.parameters[0]?.name.getText(file) !== 'scope') continue;
        const usesScope = (node: ts.Node): boolean =>
          (ts.isIdentifier(node) && node.text === 'scope') ||
          ts.forEachChild(node, usesScope) === true;
        if (!usesScope(member.body)) {
          offenders.push(
            `${path}#${statement.name.text}.${member.name.getText(file)} ignores its scope`,
          );
        }
      }
    }
  }
  return offenders;
}

/** Modules whose repositories hold Organization data, scope first. */
const SCANNED_MODULES = ['payment-core', 'checkout', 'webhooks'] as const;
/**
 * Identity's repositories that hold Organization data and take a scope: its
 * Publishable Keys and API Keys.
 * (Its User, Organization and session repositories predate ADR 0006's scope
 * and are keyed by the principal; they are not scanned yet.)
 */
const SCANNED_FILES = [
  'identity/domain/repositories/publishable-key.repository.ts',
  'identity/infrastructure/prisma/publishable-key.repository.ts',
  'identity/domain/repositories/api-key.repository.ts',
  'identity/infrastructure/prisma/api-key.repository.ts',
] as const;

const files = [
  ...SCANNED_MODULES.flatMap((module) => repositoryFiles(join(SRC, module))),
  ...SCANNED_FILES.map((file) => join(SRC, file)),
].map((path) => ({
  path: relative(SRC, path).split(sep).join('/'),
  text: readFileSync(path, 'utf8'),
}));

describe('Organization isolation (static)', () => {
  it('is actually scanning the repositories', () => {
    const paths = files.map((f) => f.path);
    expect(paths).toContain(`${PRISMA_ADAPTER}payment.repository.ts`);
    expect(paths).toContain(
      `${PRISMA_ADAPTER}console-read/payments-read.repository.ts`,
    );
    expect(paths).toContain(
      `${PRISMA_ADAPTER}test-gateway-attempt.repository.ts`,
    );
    expect(paths).toContain(
      'checkout/infrastructure/prisma/pricing-plan.repository.ts',
    );
    expect(paths).toContain(
      'checkout/domain/repositories/pricing-plan.repository.ts',
    );
    expect(paths).toContain(
      'webhooks/infrastructure/prisma/webhook-endpoint.repository.ts',
    );
    expect(paths).toContain(
      'webhooks/domain/repositories/webhook-delivery.repository.ts',
    );
    expect(paths).toContain(
      'identity/infrastructure/prisma/publishable-key.repository.ts',
    );
    expect(paths).toContain(
      'identity/infrastructure/prisma/api-key.repository.ts',
    );
  });

  it('every repository method takes an Organization scope first', () => {
    expect(unscopedRepositoryMembers(files)).toEqual([]);
  });

  it('flags a method with no scope', () => {
    expect(
      unscopedRepositoryMembers([
        {
          path: 'x.repository.ts',
          text: `export class XRepository {
            async findById(id: string) { return id; }
          }`,
        },
      ]),
    ).toEqual(['x.repository.ts#XRepository.findById']);
  });

  it('flags a scope that is not the first parameter', () => {
    expect(
      unscopedRepositoryMembers([
        {
          path: 'x.repository.ts',
          text: `export class XRepository {
            async findById(id: string, scope: unknown) { return [id, scope]; }
          }`,
        },
      ]),
    ).toEqual(['x.repository.ts#XRepository.findById']);
  });

  it('flags an exported query builder with no scope', () => {
    expect(
      unscopedRepositoryMembers([
        {
          path: 'x.repository.ts',
          text: 'export function expiredQuery(now: Date) { return now; }',
        },
      ]),
    ).toEqual(['x.repository.ts#expiredQuery']);
  });

  it('accepts scoped methods, private helpers and the constructor', () => {
    expect(
      unscopedRepositoryMembers([
        {
          path: 'x.repository.ts',
          text: `export class XRepository {
            constructor(private readonly ctx: unknown) {}
            async list(scope: unknown, limit: number) { return [scope, limit]; }
            private where(query: unknown) { return query; }
          }`,
        },
      ]),
    ).toEqual([]);
  });
});

describe('Mode isolation (static)', () => {
  it('every query on a Mode-owned table filters by Mode as well as Organization', () => {
    expect(modelessScopeUses(files)).toEqual([]);
  });

  it('flags a filter on the Organization alone', () => {
    expect(
      modelessScopeUses([
        {
          path: 'x.repository.ts',
          text: `export class XRepository {
            find(scope: S, id: string) {
              return db.x.findFirst({ where: { id, organizationId: scope.organizationId } });
            }
          }`,
        },
      ]),
    ).toEqual(['x.repository.ts:3 organizationId without mode']);
  });

  it("flags the scope's Organization passed on without its Mode", () => {
    expect(
      modelessScopeUses([
        {
          path: 'x.repository.ts',
          text: `export class XRepository {
            find(scope: S, id: string) {
              return rowFor(scope.organizationId, id);
            }
          }`,
        },
      ]),
    ).toEqual(['x.repository.ts:3 scope.organizationId without mode']);
  });

  it('flags a method that takes a scope and never uses it', () => {
    expect(
      modelessScopeUses([
        {
          path: 'x.repository.ts',
          text: `export class XRepository {
            find(scope: S, hash: string) {
              return db.x.findFirst({ where: { hash } });
            }
          }`,
        },
      ]),
    ).toEqual(['x.repository.ts#XRepository.find ignores its scope']);
  });

  it('accepts the scope helpers, an explicit Mode and delegation', () => {
    expect(
      modelessScopeUses([
        {
          path: 'x.repository.ts',
          text: `export abstract class XRepository {
            a(scope: S) { return db.x.findMany({ where: scopeWhere(scope) }); }
            b(scope: S) { return db.x.create({ data: { ...scopeData(scope), id: 1 } }); }
            c(scope: S) {
              return db.x.findFirst({
                where: { organizationId: scope.organizationId, mode: scope.mode },
              });
            }
            d(scope: S, id: string) { return this.a(scope); }
            abstract e(scope: S): Promise<void>;
          }`,
        },
      ]),
    ).toEqual([]);
  });
});

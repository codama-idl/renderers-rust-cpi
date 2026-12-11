import { CODAMA_ERROR__RENDERERS__UNSUPPORTED_NODE, CodamaError } from '@codama/errors';
import type { Node, NodeKind } from '@codama/nodes';

type AttributeRule = (value: unknown) => boolean;

const isInteger: AttributeRule = value => Number.isSafeInteger(value);
const isNonNegativeInteger: AttributeRule = value => Number.isSafeInteger(value) && (value as number) >= 0;
const isNumber: AttributeRule = value => typeof value === 'number' && Number.isFinite(value);
const isBoolean: AttributeRule = value => typeof value === 'boolean';
const isBooleanOrEither: AttributeRule = value => typeof value === 'boolean' || value === 'either';
/** Lets an optional attribute be `null`, which JSON IDLs may use for absent values. */
const optional =
    (rule: AttributeRule): AttributeRule =>
    value =>
        value === null || rule(value);
const isOneOf =
    (...values: string[]): AttributeRule =>
    value =>
        typeof value === 'string' && values.includes(value);

const NUMBER_FORMATS = ['f32', 'f64', 'i8', 'i16', 'i32', 'i64', 'i128', 'shortU16', 'u8', 'u16', 'u32', 'u64', 'u128'];

/**
 * The attributes of nodes that are written into generated code as they are, e.g. numbers
 * and booleans, along with the values they may hold. This includes the attributes that
 * make up the byte sizes and offsets of instruction data, e.g. fixed sizes and padded
 * offsets. Strings written into generated code, such as docs, addresses and string
 * values, are escaped where they are rendered instead.
 * Account flags are validated too: they only drive conditions, but a string such as
 * `"false"` would otherwise be read as true. Only optional attributes may be `null`.
 */
const ATTRIBUTE_RULES: Partial<Record<NodeKind, Record<string, AttributeRule>>> = {
    booleanValueNode: { boolean: isBoolean },
    fixedCountNode: { value: isNonNegativeInteger },
    fixedSizeTypeNode: { size: isNonNegativeInteger },
    instructionAccountNode: {
        isOptional: optional(isBoolean),
        isSigner: optional(isBooleanOrEither),
        isWritable: optional(isBoolean),
    },
    instructionRemainingAccountsNode: {
        isOptional: optional(isBoolean),
        isSigner: optional(isBooleanOrEither),
        isWritable: optional(isBoolean),
    },
    numberTypeNode: { format: isOneOf(...NUMBER_FORMATS) },
    numberValueNode: { number: isNumber },
    postOffsetTypeNode: { offset: isInteger },
    preOffsetTypeNode: { offset: isInteger },
};

/**
 * Asserts that the attributes of a tree written into generated code as they are hold the
 * values their types allow, e.g. that a size is an integer rather than an arbitrary string.
 *
 * IDLs are loaded from JSON without validation, so their attributes may hold any value
 * regardless of their types. Rendering them as they are could produce code that does not
 * compile or, worse, code that was not described by the IDL.
 *
 * @param node - The root of the tree to validate, e.g. a root node.
 * @throws `CODAMA_ERROR__RENDERERS__UNSUPPORTED_NODE` with the first node holding an invalid attribute.
 *
 * @example
 * ```ts
 * assertValidRenderedAttributes(root);
 * ```
 */
export function assertValidRenderedAttributes(node: Node): void {
    const rules = ATTRIBUTE_RULES[node.kind] ?? {};
    Object.entries(node).forEach(([key, value]) => {
        const rule = rules[key];
        if (value !== undefined && rule && !rule(value)) {
            throw new CodamaError(CODAMA_ERROR__RENDERERS__UNSUPPORTED_NODE, { kind: node.kind, node });
        }
    });
    Object.values(node).forEach(value => {
        const children: unknown[] = Array.isArray(value) ? value : [value];
        children.filter(isNodeObject).forEach(assertValidRenderedAttributes);
    });
}

function isNodeObject(value: unknown): value is Node {
    return typeof value === 'object' && value !== null && typeof (value as { kind?: unknown }).kind === 'string';
}

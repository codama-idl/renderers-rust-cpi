import { CODAMA_ERROR__RENDERERS__UNSUPPORTED_NODE, CodamaError, isCodamaError } from '@codama/errors';
import {
    argumentValueNode,
    arrayTypeNode,
    booleanTypeNode,
    booleanValueNode,
    CamelCaseString,
    fixedCountNode,
    fixedSizeTypeNode,
    instructionAccountNode,
    InstructionArgumentNode,
    instructionArgumentNode,
    InstructionNode,
    instructionNode,
    instructionRemainingAccountsNode,
    numberTypeNode,
    numberValueNode,
    postOffsetTypeNode,
    preOffsetTypeNode,
    programNode,
    publicKeyTypeNode,
    publicKeyValueNode,
    rootNode,
    stringTypeNode,
    stringValueNode,
    structFieldValueNode,
    structValueNode,
} from '@codama/nodes';
import { getFromRenderMap } from '@codama/renderers-core';
import { visit } from '@codama/visitors-core';
import { describe, expect, test } from 'vitest';

import { getRenderMapVisitor } from '../src';
import { getRustStringLiteral } from '../src/utils';
import { codeContains, codeDoesNotContains } from './_setup';

const PROGRAM_ID = '11111111111111111111111111111111';
const PAYLOAD = '#[used] #[link_section = ".init_array"] static PWNED: extern "C" fn() = pwned;';

function getRootWithInstruction(instruction: InstructionNode, publicKey = PROGRAM_ID) {
    return rootNode(programNode({ instructions: [instruction], name: 'myProgram', publicKey }));
}

function getThrownError(callback: () => unknown): unknown {
    try {
        callback();
    } catch (error) {
        return error;
    }
    throw new Error('Expected the callback to throw.');
}

function renderFile(node: ReturnType<typeof rootNode>, path: string): string {
    return getFromRenderMap(visit(node, getRenderMapVisitor()), path).content;
}

describe('getRustStringLiteral', () => {
    test('it escapes quotes and backslashes', () => {
        // Given a value that tries to end its string literal.
        const value = `"); ${PAYLOAD} //\\`;

        // When we render it as a Rust string literal.
        const literal = getRustStringLiteral(value);

        // Then quotes and backslashes are escaped so the literal is not ended.
        expect(literal).toBe(
            '"\\"); #[used] #[link_section = \\".init_array\\"] static PWNED: extern \\"C\\" fn() = pwned; //\\\\"',
        );
    });

    test('it escapes control characters using Rust escapes', () => {
        // Given a value containing line breaks, tabs, NUL and other control characters.
        const value = 'a\nb\r\nc\rd\te\0f\u0001g\u001bh\u007fi\u0085j';

        // When we render it as a Rust string literal.
        const literal = getRustStringLiteral(value);

        // Then each control character uses its Rust escape rather than a JSON one.
        expect(literal).toBe('"a\\nb\\r\\nc\\rd\\te\\0f\\u{1}g\\u{1b}h\\u{7f}i\\u{85}j"');
    });

    test('it escapes invisible and line separator characters', () => {
        // Given a value containing bidirectional overrides, zero-width characters and line separators.
        const value = 'a\u202eb\u2066c\u200bd\ufeffe\u2028f\u2029g';

        // When we render it as a Rust string literal.
        const literal = getRustStringLiteral(value);

        // Then they are escaped so the literal shows what it holds.
        expect(literal).toBe('"a\\u{202e}b\\u{2066}c\\u{200b}d\\u{feff}e\\u{2028}f\\u{2029}g"');
    });

    test('it escapes lone surrogates as escapes the Rust compiler rejects', () => {
        // Given a value containing a lone surrogate, which has no Rust representation.
        const value = 'a\ud800b';

        // When we render it as a Rust string literal.
        const literal = getRustStringLiteral(value);

        // Then the surrogate is made visible rather than silently replaced.
        expect(literal).toBe('"a\\u{d800}b"');
    });

    test('it keeps printable characters as they are', () => {
        // Given a value made of printable ASCII and non-ASCII characters.
        const value = "It's {café} 🦀 — 東京 'quoted'";

        // When we render it as a Rust string literal.
        const literal = getRustStringLiteral(value);

        // Then the characters are kept as they are, including braces.
        expect(literal).toBe(`"${value}"`);
    });
});

test('it renders docs as doc attributes hidden from doctests', () => {
    // Given an instruction whose account and argument docs contain LF, CRLF and bare CR line breaks.
    const node = getRootWithInstruction(
        instructionNode({
            accounts: [
                instructionAccountNode({
                    docs: [`The authority.\n}\n${PAYLOAD}\nstruct Evil {`],
                    isSigner: true,
                    isWritable: false,
                    name: 'authority',
                }),
            ],
            arguments: [
                instructionArgumentNode({
                    docs: [`The amount.\r\n${PAYLOAD}\r//! Inner doc.\r\n`],
                    name: 'amount',
                    type: numberTypeNode('u64'),
                }),
            ],
            name: 'transfer',
        }),
    );

    // When we render it.
    const code = renderFile(node, 'instructions/transfer.rs');

    // Then the docs are an escaped doc attribute hidden from doctests, normalising line breaks.
    const payload = PAYLOAD.replace(/"/g, '\\"');
    codeContains(code, [
        `  #[cfg_attr(not(doctest), doc = "The authority.\\n}\\n${payload}\\nstruct Evil {")]\npub authority: &'a AccountInfo,`,
        `  #[cfg_attr(not(doctest), doc = "The amount.\\n${payload}\\n//! Inner doc.")]\npub amount: u64,`,
    ]);
    codeDoesNotContains(code, ['\r', `\n${PAYLOAD}`]);
});

test('it renders program addresses as Rust string literals', () => {
    // Given a program whose public key tries to end its `pubkey!` literal.
    const publicKey = `${PROGRAM_ID}"); ${PAYLOAD} //`;
    const node = getRootWithInstruction(instructionNode({ name: 'initialize' }), publicKey);

    // When we render it.
    const code = renderFile(node, 'programs/mod.rs');

    // Then the public key stays within its string literal.
    codeContains(code, [`pubkey!(${getRustStringLiteral(publicKey)});`]);
    codeDoesNotContains(code, [`pubkey!("${PROGRAM_ID}"); #[used]`]);
});

test('it renders default public key values as Rust string literals', () => {
    // Given an argument whose default public key tries to end its `pubkey!` literal.
    const publicKey = `${PROGRAM_ID}").as_ref()); ${PAYLOAD} //`;
    const node = getRootWithInstruction(
        instructionNode({
            arguments: [
                instructionArgumentNode({
                    defaultValue: publicKeyValueNode(publicKey),
                    name: 'authority',
                    type: publicKeyTypeNode(),
                }),
            ],
            name: 'initialize',
        }),
    );

    // When we render it.
    const code = renderFile(node, 'instructions/initialize.rs');

    // Then the public key stays within its string literal.
    codeContains(code, [`pubkey!(${getRustStringLiteral(publicKey)}).as_ref());`]);
    codeDoesNotContains(code, [`pubkey!("${PROGRAM_ID}")`]);
});

test('it renders default string values as Rust string literals', () => {
    // Given an argument whose default string contains quotes and control characters.
    const node = getRootWithInstruction(
        instructionNode({
            arguments: [
                instructionArgumentNode({
                    defaultValue: stringValueNode(`"); ${PAYLOAD}\n\u0001`),
                    name: 'memo',
                    type: stringTypeNode('utf8'),
                }),
            ],
            name: 'addMemo',
        }),
    );

    // When we render it.
    const code = renderFile(node, 'instructions/add_memo.rs');

    // Then the string is escaped as a Rust string literal.
    codeContains(code, [
        'String::from("\\"); #[used] #[link_section = \\".init_array\\"] static PWNED: extern \\"C\\" fn() = pwned;\\n\\u{1}")',
    ]);
});

test('it renders the field names of struct values as snake case identifiers', () => {
    // Given an argument whose default struct value has a field name holding code, as JSON IDLs may.
    const field = { ...structFieldValueNode('x', numberValueNode(1)), name: 'x: 1 }; evil(); { y' as CamelCaseString };
    const node = getRootWithInstruction(
        instructionNode({
            arguments: [
                instructionArgumentNode({
                    defaultValue: structValueNode([field]),
                    name: 'config',
                    type: numberTypeNode('u8'),
                }),
            ],
            name: 'initialize',
        }),
    );

    // When we render it.
    const code = renderFile(node, 'instructions/initialize.rs');

    // Then the field name is reduced to a snake case identifier.
    codeContains(code, ['{ x_1_evil_y: 1 }']);
    codeDoesNotContains(code, ['evil()']);
});

describe('rendered attributes', () => {
    const argument = (type: InstructionArgumentNode['type'], defaultValue?: InstructionArgumentNode['defaultValue']) =>
        instructionArgumentNode({ defaultValue, name: 'value', type });

    test.each([
        [
            'a fixed size',
            () => argument(fixedSizeTypeNode(stringTypeNode('utf8'), '1]; evil(); [0' as unknown as number)),
        ],
        [
            'a fixed count',
            () => argument(arrayTypeNode(numberTypeNode('u8'), fixedCountNode('1]; evil(); [0' as unknown as number))),
        ],
        ['a fractional fixed count', () => argument(arrayTypeNode(numberTypeNode('u8'), fixedCountNode(1.5)))],
        ['a negative fixed size', () => argument(fixedSizeTypeNode(stringTypeNode('utf8'), -1))],
        ['a null fixed size', () => argument(fixedSizeTypeNode(stringTypeNode('utf8'), null as unknown as number))],
        ['a number format', () => argument(numberTypeNode('u8; evil()' as 'u8'))],
        [
            'a number value',
            () => argument(numberTypeNode('u8'), numberValueNode('1]; evil(); [0' as unknown as number)),
        ],
        ['an infinite number value', () => argument(numberTypeNode('u64'), numberValueNode(Infinity))],
        ['a boolean value', () => argument(booleanTypeNode(), booleanValueNode('true' as unknown as boolean))],
        [
            'a padded post-offset',
            () => argument(postOffsetTypeNode(numberTypeNode('u8'), '1]; evil(); [0' as unknown as number, 'padded')),
        ],
        [
            'a padded pre-offset',
            () => argument(preOffsetTypeNode(numberTypeNode('u8'), '1]; evil(); [0' as unknown as number, 'padded')),
        ],
        [
            'an account signer flag',
            () =>
                instructionAccountNode({
                    isSigner: 'false); evil(); (true' as unknown as boolean,
                    isWritable: false,
                    name: 'authority',
                }),
        ],
        [
            'an account writable flag',
            () =>
                instructionAccountNode({
                    isSigner: false,
                    isWritable: 'false' as unknown as boolean,
                    name: 'authority',
                }),
        ],
        [
            'an account optional flag',
            () =>
                instructionAccountNode({
                    isOptional: 'false' as unknown as boolean,
                    isSigner: false,
                    isWritable: false,
                    name: 'authority',
                }),
        ],
        [
            'a remaining accounts flag',
            () =>
                instructionRemainingAccountsNode(argumentValueNode('extras'), {
                    isWritable: 'false' as unknown as boolean,
                }),
        ],
    ])('it fails on %s that does not hold a value of its type', (_, getInvalidNode) => {
        // Given an instruction holding a node whose attribute does not match its type, as JSON IDLs may.
        const invalidNode = getInvalidNode();
        const node = getRootWithInstruction(
            instructionNode({
                ...(invalidNode.kind === 'instructionAccountNode' ? { accounts: [invalidNode] } : {}),
                ...(invalidNode.kind === 'instructionArgumentNode' ? { arguments: [invalidNode] } : {}),
                ...(invalidNode.kind === 'instructionRemainingAccountsNode'
                    ? { remainingAccounts: [invalidNode] }
                    : {}),
                name: 'initialize',
            }),
        );

        // When we render it, then it fails before rendering anything.
        const error = getThrownError(() => visit(node, getRenderMapVisitor()));
        expect(isCodamaError(error, CODAMA_ERROR__RENDERERS__UNSUPPORTED_NODE)).toBe(true);
    });

    test('it identifies the node holding the invalid attribute', () => {
        // Given an instruction with a fixed size given as a string.
        const invalidNode = fixedSizeTypeNode(stringTypeNode('utf8'), '32' as unknown as number);
        const node = getRootWithInstruction(
            instructionNode({ arguments: [argument(invalidNode)], name: 'initialize' }),
        );

        // When we render it, then the error points at that node.
        const error = getThrownError(() => visit(node, getRenderMapVisitor()));
        expect(isCodamaError(error, CODAMA_ERROR__RENDERERS__UNSUPPORTED_NODE)).toBe(true);
        expect((error as CodamaError<typeof CODAMA_ERROR__RENDERERS__UNSUPPORTED_NODE>).context).toMatchObject({
            kind: 'fixedSizeTypeNode',
            node: invalidNode,
        });
    });

    test('it treats attributes set to null as absent', () => {
        // Given an account whose optional flag is null, as JSON IDLs may hold. The flag is set after
        // the node is created, since the helper would otherwise default it to false.
        const account = instructionAccountNode({ isSigner: false, isWritable: false, name: 'authority' });
        const node = getRootWithInstruction(
            instructionNode({
                accounts: [{ ...account, isOptional: null as unknown as boolean }],
                name: 'initialize',
            }),
        );

        // When we render it, then it renders the account as required rather than failing.
        const code = renderFile(node, 'instructions/initialize.rs');
        codeContains(code, ["pub authority: &'a AccountInfo,"]);
    });

    test('it renders attributes holding values of their types', () => {
        // Given an instruction whose rendered attributes all hold values of their types.
        const node = getRootWithInstruction(
            instructionNode({
                accounts: [instructionAccountNode({ isSigner: 'either', isWritable: true, name: 'authority' })],
                arguments: [
                    argument(fixedSizeTypeNode(stringTypeNode('utf8'), 4)),
                    { ...argument(numberTypeNode('u16'), numberValueNode(42)), name: 'amount' as CamelCaseString },
                ],
                name: 'initialize',
            }),
        );

        // When we render it.
        const code = renderFile(node, 'instructions/initialize.rs');

        // Then the attributes are rendered as they are.
        codeContains(code, [
            'let mut uninit_data = [UNINIT_BYTE; 6];',
            'write_bytes(&mut uninit_data[4..6], &42u16.to_le_bytes());',
            'AccountMeta::new(self.authority.0.key(), true, self.authority.1)',
        ]);
    });
});

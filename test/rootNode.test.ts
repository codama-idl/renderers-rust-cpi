import { CODAMA_ERROR__RENDERERS__UNSUPPORTED_NODE, CODAMA_ERROR__VERSION_MISMATCH, CodamaError } from '@codama/errors';
import { getFromRenderMap } from '@codama/fragments';
import {
    CODAMA_VERSION,
    definedTypeLinkNode,
    injectedValueNode,
    instructionAccountNode,
    instructionNode,
    integerTypeNode,
    programNode,
    rootNode,
    structFieldTypeNode,
    structTypeNode,
    textNode,
} from '@codama/nodes';
import { visit } from '@codama/visitors-core';
import { expect, test } from 'vitest';

import { getRenderMapVisitor } from '../src';
import { codeContains } from './_setup';

const PUBLIC_KEY = '11111111111111111111111111111111';

test('it rejects root nodes of another major version', () => {
    // Given a root node of the Codama v1 standard.
    const node = {
        ...rootNode(programNode({ identifier: 'myProgram', publicKey: PUBLIC_KEY })),
        version: '1.3.0' as const,
    };

    // Then rendering it fails with a version mismatch.
    expect(() => visit(node as never, getRenderMapVisitor())).toThrow(
        new CodamaError(CODAMA_ERROR__VERSION_MISMATCH, { codamaVersion: CODAMA_VERSION, rootVersion: '1.3.0' }),
    );
});

test('it rejects instruction data that links to a defined type', () => {
    // Given an instruction whose data links to a defined type.
    const data = definedTypeLinkNode('transferArgs');
    const instruction = instructionNode({ data, identifier: 'transfer' });
    const node = rootNode(programNode({ identifier: 'myProgram', instructions: [instruction], publicKey: PUBLIC_KEY }));

    // Then rendering it fails, since only struct data is supported.
    expect(() => visit(node, getRenderMapVisitor())).toThrow(
        new CodamaError(CODAMA_ERROR__RENDERERS__UNSUPPORTED_NODE, { path: [instruction, data] }),
    );
});

test('it treats injected default values as having no default', () => {
    // Given an instruction whose bump argument defaults to a value injected from the instruction context,
    // as `codama upgrade` produces for v1 defaults such as `accountBumpValueNode`.
    const node = rootNode(
        programNode({
            identifier: 'myProgram',
            instructions: [
                instructionNode({
                    data: structTypeNode([
                        structFieldTypeNode({
                            defaultValue: injectedValueNode({ key: 'bump' }),
                            identifier: 'bump',
                            type: integerTypeNode('u8'),
                        }),
                    ]),
                    identifier: 'createVault',
                }),
            ],
            publicKey: PUBLIC_KEY,
        }),
    );

    // When we render it.
    const renderMap = visit(node, getRenderMapVisitor());

    // Then the bump is a required argument.
    codeContains(getFromRenderMap(renderMap, 'instructions/create_vault.rs').content, 'pub bump: u8');
});

test('it renders names and docs of the Codama v2 standard', () => {
    // Given a snake_case instruction whose account is documented with a text node.
    const node = rootNode(
        programNode({
            identifier: 'myProgram',
            instructions: [
                instructionNode({
                    accounts: [
                        instructionAccountNode({
                            docs: textNode({ content: 'The account to close.\nMust be empty.' }),
                            identifier: 'target_account',
                            isSigner: false,
                            isWritable: true,
                        }),
                    ],
                    identifier: 'close_account',
                }),
            ],
            publicKey: PUBLIC_KEY,
        }),
    );

    // When we render it.
    const renderMap = visit(node, getRenderMapVisitor());

    // Then names are cased and docs are rendered as a doc attribute.
    codeContains(getFromRenderMap(renderMap, 'instructions/close_account.rs').content, [
        'pub struct CloseAccount',
        '#[cfg_attr(not(doctest), doc = "The account to close.\\nMust be empty.")]',
        'pub target_account:',
    ]);
});

test('it writes arguments with injected default values from the instruction struct', () => {
    // Given an instruction with several arguments, one of which defaults to an injected value.
    const node = rootNode(
        programNode({
            identifier: 'myProgram',
            instructions: [
                instructionNode({
                    data: structTypeNode([
                        structFieldTypeNode({ identifier: 'amount', type: integerTypeNode('u64') }),
                        structFieldTypeNode({
                            defaultValue: injectedValueNode({ key: 'bump' }),
                            identifier: 'bump',
                            type: integerTypeNode('u8'),
                        }),
                    ]),
                    identifier: 'createVault',
                }),
            ],
            publicKey: PUBLIC_KEY,
        }),
    );

    // When we render it.
    const renderMap = visit(node, getRenderMapVisitor());

    // Then the bump is written from the struct field.
    codeContains(getFromRenderMap(renderMap, 'instructions/create_vault.rs').content, 'uninit_data[8] = self.bump;');
});

test('it detects conflicts between accounts and arguments of different casings', () => {
    // Given an account and an argument whose identifiers render to the same snake_case name.
    const node = rootNode(
        programNode({
            identifier: 'myProgram',
            instructions: [
                instructionNode({
                    accounts: [instructionAccountNode({ identifier: 'myAccount', isSigner: false, isWritable: false })],
                    data: structTypeNode([
                        structFieldTypeNode({ identifier: 'my_account', type: integerTypeNode('u8') }),
                    ]),
                    identifier: 'clash',
                }),
            ],
            publicKey: PUBLIC_KEY,
        }),
    );

    // When we render it.
    const renderMap = visit(node, getRenderMapVisitor());

    // Then the argument is suffixed so the struct fields do not collide.
    codeContains(getFromRenderMap(renderMap, 'instructions/clash.rs').content, [
        'pub my_account: &',
        'pub my_account_arg: u8',
    ]);
});

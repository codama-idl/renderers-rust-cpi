import { CODAMA_ERROR__RENDERERS__UNSUPPORTED_NODE, CodamaError } from '@codama/errors';
import { REGISTERED_TYPE_NODE_KINDS } from '@codama/nodes';
import { extendVisitor, pipe, staticVisitor } from '@codama/visitors-core';

import type { ParsedInstructionArgument } from '../fragments';
import { addFragmentImports, Fragment, fragment, getSize } from '../utils';

export function getInstructionArgumentAssignmentVisitor(argument: ParsedInstructionArgument, offset: number) {
    return pipe(
        staticVisitor((): [Fragment, number] => [fragment``, 0], {
            keys: [...REGISTERED_TYPE_NODE_KINDS, 'definedTypeLinkNode'],
        }),
        v =>
            extendVisitor(v, {
                visitArrayType() {
                    return [fragment``, 0];
                },

                visitBooleanType() {
                    return [fragment``, 0];
                },

                visitBytesType() {
                    return [fragment``, 0];
                },

                visitDefinedTypeLink() {
                    return [fragment``, 0];
                },

                visitEnumType() {
                    return [fragment``, 0];
                },

                visitEnumVariantType() {
                    return [fragment``, 0];
                },

                visitIntegerType(numberType) {
                    // A size-prefixed number is not written, as v1 skipped size-prefixed type nodes.
                    const size = getSize(numberType);
                    if (size !== null && typeof size !== 'number') {
                        return [fragment``, 0];
                    }

                    if (numberType.format === 'u8') {
                        let value: Fragment;
                        if (argument.resolvedDefaultValue) {
                            value = fragment`${argument.resolvedDefaultValue}`;
                        } else {
                            value = fragment`self.${argument.displayName}`;
                        }
                        return [fragment`uninit_data[${offset}] = ${value};`, offset + 1];
                    } else {
                        let value: Fragment;
                        if (argument.resolvedDefaultValue) {
                            value = fragment`${argument.resolvedDefaultValue}${numberType.format}`;
                        } else {
                            value = fragment`self.${argument.displayName}`;
                        }
                        return [
                            addFragmentImports(
                                fragment`write_bytes(&mut uninit_data[${offset}..${offset + argument.fixedSize!}], &${value}.to_le_bytes());`,
                                ['super::write_bytes'],
                            ),
                            offset + argument.fixedSize!,
                        ];
                    }
                },

                visitMapType() {
                    return [fragment``, 0];
                },

                visitOptionType() {
                    return [fragment``, 0];
                },

                visitPublicKeyType() {
                    let value: Fragment;
                    if (argument.resolvedDefaultValue) {
                        value = fragment`${argument.resolvedDefaultValue}`;
                    } else {
                        value = fragment`self.${argument.displayName}`;
                    }
                    return [
                        addFragmentImports(
                            fragment`write_bytes(&mut uninit_data[${offset}..${offset + argument.fixedSize!}], ${value}.as_ref());`,
                            ['super::write_bytes'],
                        ),
                        offset + argument.fixedSize!,
                    ];
                },

                visitRemainderOptionType(node) {
                    throw new CodamaError(CODAMA_ERROR__RENDERERS__UNSUPPORTED_NODE, { path: [node] });
                },

                visitSetType() {
                    return [fragment``, 0];
                },

                visitStringType(stringType) {
                    // Only fixed-size strings are written; other strings are not supported here yet.
                    if (typeof getSize(stringType) !== 'number') {
                        return [fragment``, 0];
                    }

                    let value: Fragment;
                    if (argument.resolvedDefaultValue) {
                        value = fragment`&${argument.resolvedDefaultValue}`;
                    } else {
                        value = fragment`self.${argument.displayName}.as_ref()`;
                    }
                    return [
                        addFragmentImports(
                            fragment`write_bytes(&mut uninit_data[${offset}..${offset + argument.fixedSize!}], ${value});`,
                            ['super::write_bytes'],
                        ),
                        offset + argument.fixedSize!,
                    ];
                },

                visitStructFieldType() {
                    return [fragment``, 0];
                },

                visitStructType() {
                    return [fragment``, 0];
                },

                visitTupleType() {
                    return [fragment``, 0];
                },

                visitZeroableOptionType(node) {
                    throw new CodamaError(CODAMA_ERROR__RENDERERS__UNSUPPORTED_NODE, { path: [node] });
                },
            }),
    );
}

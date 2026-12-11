# @codama/renderers-rust-cpi

## 0.1.5

### Patch Changes

- [#160](https://github.com/codama-idl/renderers-rust-cpi/pull/160) [`26ad474`](https://github.com/codama-idl/renderers-rust-cpi/commit/26ad4748df96112b19752bc3df38817749c8c7b4) Thanks [@lorisleiva](https://github.com/lorisleiva)! - Escape and validate IDL values written into generated code. Docs from the IDL are rendered as escaped `doc` attributes hidden from doctests, e.g. `#[cfg_attr(not(doctest), doc = "…")]`, so that they cannot write code and code blocks within them are not run by `cargo test`. Program addresses, default public keys and default strings are rendered as escaped Rust string literals. The field names of struct values are now rendered in snake case. Attributes rendered as they are, such as fixed sizes and counts, padded offsets, number formats, and number and boolean values, must hold a value of their type, or rendering throws `CODAMA_ERROR__RENDERERS__UNSUPPORTED_NODE`. Account flags, i.e. `isSigner`, `isWritable` and `isOptional`, must be booleans too, or `either` for `isSigner`. Attributes given with another type, e.g. a size given as a string, now throw instead of being rendered as they are.

## 0.1.4

### Patch Changes

- [#102](https://github.com/codama-idl/renderers-rust-cpi/pull/102) [`bbd7acd`](https://github.com/codama-idl/renderers-rust-cpi/commit/bbd7acd3eada8f4b9c3c86467980fd4d9aa6c564) Thanks [@lorisleiva](https://github.com/lorisleiva)! - Fail explicitly when rendering instructions with optional accounts instead of generating invalid Rust. Optional account strategies remain unsupported and require a dedicated implementation.

## 0.1.3

### Patch Changes

- [#75](https://github.com/codama-idl/renderers-rust-cpi/pull/75) [`79924b1`](https://github.com/codama-idl/renderers-rust-cpi/commit/79924b1f702d2cdee765a5ff71e30b431727db7d) Thanks [@lorisleiva](https://github.com/lorisleiva)! - Bump Codama dependencies to the latest version.

## 0.1.2

### Patch Changes

- [#64](https://github.com/codama-idl/renderers-rust-cpi/pull/64) [`9bf2e0d`](https://github.com/codama-idl/renderers-rust-cpi/commit/9bf2e0d2f6bfa7f31bc421e0fc8a92faa723b29d) Thanks [@lorisleiva](https://github.com/lorisleiva)! - Enable Rollup treeshaking pass

## 0.1.1

### Patch Changes

- [#54](https://github.com/codama-idl/renderers-rust-cpi/pull/54) [`9a71f3c`](https://github.com/codama-idl/renderers-rust-cpi/commit/9a71f3c531ccedf0eed9499adbd3ebd135d45566) Thanks [@lorisleiva](https://github.com/lorisleiva)! - Use latest RenderMap type from renderers-core

#!/usr/bin/env bash

set -eux

function test_project() {
    ./test/e2e/generate.cjs $1
    cd test/e2e/$1
    cargo check
    cd ../../..
}

function test_project_doctests() {
    test_project $1
    cd test/e2e/$1
    cargo test --doc
    cd ../../..
}

test_project dummy
test_project system
test_project memo
test_project_doctests escaping

import type { LanguageId } from '../types/ide';

export type LanguageCategory =
  | 'web'
  | 'systems'
  | 'scripting'
  | 'functional'
  | 'data'
  | 'devops'
  | 'markup'
  | 'hardware';

export interface LanguageMeta {
  id: LanguageId;
  label: string;
  shortLabel: string;
  extensions: string[];
  color: string;
  category: LanguageCategory;
  boilerplate: string;
}

export const LANGUAGES: LanguageMeta[] = [
  // Web & Frontend
  { id: 'javascript', label: 'JavaScript', shortLabel: 'JS', extensions: ['.js', '.mjs', '.cjs'], color: '#f7df1e', category: 'web', boilerplate: `console.log('Hello JavaScript');\n` },
  { id: 'typescript', label: 'TypeScript', shortLabel: 'TS', extensions: ['.ts', '.mts', '.cts'], color: '#3178c6', category: 'web', boilerplate: `export function greet(name: string): string {\n  return \`Hello, \${name}!\`;\n}\nconsole.log(greet('TypeScript'));\n` },
  { id: 'jsx', label: 'React JSX', shortLabel: 'JSX', extensions: ['.jsx'], color: '#61dafb', category: 'web', boilerplate: `export default function App() {\n  return <h1>Hello React</h1>;\n}\n` },
  { id: 'tsx', label: 'React TSX', shortLabel: 'TSX', extensions: ['.tsx'], color: '#38bdf8', category: 'web', boilerplate: `export default function App() {\n  return <h1>Hello React TSX</h1>;\n}\n` },
  { id: 'html', label: 'HTML', shortLabel: 'HTML', extensions: ['.html', '.htm', '.xhtml'], color: '#e34c26', category: 'web', boilerplate: `<!doctype html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  <title>App</title>\n</head>\n<body>\n  <h1>Hello</h1>\n</body>\n</html>\n` },
  { id: 'css', label: 'CSS', shortLabel: 'CSS', extensions: ['.css'], color: '#38bdf8', category: 'web', boilerplate: `body {\n  margin: 0;\n  font-family: system-ui, sans-serif;\n}\n` },
  { id: 'scss', label: 'SCSS / Sass', shortLabel: 'SCSS', extensions: ['.scss', '.sass'], color: '#f472b6', category: 'web', boilerplate: `$accent: #3b82f6;\nbody { color: $accent; }\n` },
  { id: 'less', label: 'Less', shortLabel: 'LESS', extensions: ['.less'], color: '#818cf8', category: 'web', boilerplate: `@accent: #3b82f6;\nbody { color: @accent; }\n` },
  { id: 'stylus', label: 'Stylus', shortLabel: 'STYL', extensions: ['.styl'], color: '#a3e635', category: 'web', boilerplate: `body\n  font-family system-ui\n` },
  { id: 'vue', label: 'Vue', shortLabel: 'VUE', extensions: ['.vue'], color: '#42b883', category: 'web', boilerplate: `<template>\n  <h1>Hello Vue</h1>\n</template>\n` },
  { id: 'svelte', label: 'Svelte', shortLabel: 'SVLT', extensions: ['.svelte'], color: '#ff3e00', category: 'web', boilerplate: `<script>\n  let name = 'Svelte';\n</script>\n<h1>Hello {name}</h1>\n` },
  { id: 'astro', label: 'Astro', shortLabel: 'ASTR', extensions: ['.astro'], color: '#ff5d01', category: 'web', boilerplate: `---\nconst title = 'Hello Astro';\n---\n<h1>{title}</h1>\n` },
  { id: 'pug', label: 'Pug / Jade', shortLabel: 'PUG', extensions: ['.pug', '.jade'], color: '#d97706', category: 'web', boilerplate: `doctype html\nhtml\n  body\n    h1 Hello Pug\n` },
  { id: 'coffeescript', label: 'CoffeeScript', shortLabel: 'COF', extensions: ['.coffee'], color: '#94a3b8', category: 'web', boilerplate: `console.log 'Hello CoffeeScript'\n` },
  { id: 'livescript', label: 'LiveScript', shortLabel: 'LS', extensions: ['.ls'], color: '#60a5fa', category: 'web', boilerplate: `console.log 'Hello LiveScript'\n` },
  { id: 'wasm', label: 'WebAssembly (WAT)', shortLabel: 'WAT', extensions: ['.wat', '.wast'], color: '#654ff0', category: 'web', boilerplate: `(module\n  (func (export "add") (param i32 i32) (result i32)\n    local.get 0\n    local.get 1\n    i32.add)\n)\n` },
  { id: 'webidl', label: 'WebIDL', shortLabel: 'WIDL', extensions: ['.webidl'], color: '#94a3b8', category: 'web', boilerplate: `interface Demo {\n  readonly attribute DOMString name;\n};\n` },

  // Systems & Compiled
  { id: 'c', label: 'C', shortLabel: 'C', extensions: ['.c', '.h'], color: '#60a5fa', category: 'systems', boilerplate: `#include <stdio.h>\nint main() {\n  printf("Hello C\\n");\n  return 0;\n}\n` },
  { id: 'cpp', label: 'C++', shortLabel: 'CPP', extensions: ['.cpp', '.cc', '.cxx', '.hpp', '.hh', '.hxx'], color: '#6366f1', category: 'systems', boilerplate: `#include <iostream>\nint main() {\n  std::cout << "Hello C++\\n";\n  return 0;\n}\n` },
  { id: 'csharp', label: 'C#', shortLabel: 'CS', extensions: ['.cs'], color: '#a855f7', category: 'systems', boilerplate: `using System;\nConsole.WriteLine("Hello C#");\n` },
  { id: 'objc', label: 'Objective-C', shortLabel: 'OBJC', extensions: ['.m', '.mm'], color: '#60a5fa', category: 'systems', boilerplate: `#import <Foundation/Foundation.h>\nint main() { NSLog(@"Hello"); }\n` },
  { id: 'java', label: 'Java', shortLabel: 'JAVA', extensions: ['.java'], color: '#ef4444', category: 'systems', boilerplate: `public class Main {\n  public static void main(String[] args) {\n    System.out.println("Hello Java");\n  }\n}\n` },
  { id: 'rust', label: 'Rust', shortLabel: 'RS', extensions: ['.rs'], color: '#f97316', category: 'systems', boilerplate: `fn main() {\n  println!("Hello Rust");\n}\n` },
  { id: 'go', label: 'Go', shortLabel: 'GO', extensions: ['.go'], color: '#06b6d4', category: 'systems', boilerplate: `package main\nimport "fmt"\nfunc main() {\n  fmt.Println("Hello Go")\n}\n` },
  { id: 'zig', label: 'Zig', shortLabel: 'ZIG', extensions: ['.zig'], color: '#f59e0b', category: 'systems', boilerplate: `const std = @import("std");\npub fn main() void {\n  std.debug.print("Hello Zig\\n", .{});\n}\n` },
  { id: 'nim', label: 'Nim', shortLabel: 'NIM', extensions: ['.nim'], color: '#facc15', category: 'systems', boilerplate: `echo "Hello Nim"\n` },
  { id: 'd', label: 'D', shortLabel: 'D', extensions: ['.d'], color: '#ef4444', category: 'systems', boilerplate: `import std.stdio;\nvoid main() { writeln("Hello D"); }\n` },
  { id: 'swift', label: 'Swift', shortLabel: 'SWFT', extensions: ['.swift'], color: '#fb923c', category: 'systems', boilerplate: `print("Hello Swift")\n` },
  { id: 'kotlin', label: 'Kotlin', shortLabel: 'KT', extensions: ['.kt', '.kts'], color: '#c084fc', category: 'systems', boilerplate: `fun main() {\n  println("Hello Kotlin")\n}\n` },
  { id: 'dart', label: 'Dart', shortLabel: 'DART', extensions: ['.dart'], color: '#0ea5e9', category: 'systems', boilerplate: `void main() {\n  print('Hello Dart');\n}\n` },
  { id: 'scala', label: 'Scala', shortLabel: 'SCAL', extensions: ['.scala', '.sc'], color: '#f87171', category: 'systems', boilerplate: `object Main extends App {\n  println("Hello Scala")\n}\n` },
  { id: 'groovy', label: 'Groovy', shortLabel: 'GRV', extensions: ['.groovy', '.gradle'], color: '#38bdf8', category: 'systems', boilerplate: `println "Hello Groovy"\n` },
  { id: 'crystal', label: 'Crystal', shortLabel: 'CR', extensions: ['.cr'], color: '#e2e8f0', category: 'systems', boilerplate: `puts "Hello Crystal"\n` },
  { id: 'haxe', label: 'Haxe', shortLabel: 'HX', extensions: ['.hx'], color: '#fb923c', category: 'systems', boilerplate: `class Main { static function main() { trace("Hello"); } }\n` },
  { id: 'pascal', label: 'Pascal / Delphi', shortLabel: 'PAS', extensions: ['.pas', '.pp', '.dpr'], color: '#60a5fa', category: 'systems', boilerplate: `program Hello;\nbegin\n  writeln('Hello Pascal');\nend.\n` },
  { id: 'fortran', label: 'Fortran', shortLabel: 'F90', extensions: ['.f', '.f90', '.f95', '.for'], color: '#a855f7', category: 'systems', boilerplate: `program hello\n  print *, "Hello Fortran"\nend program hello\n` },
  { id: 'cobol', label: 'COBOL', shortLabel: 'COB', extensions: ['.cob', '.cbl'], color: '#38bdf8', category: 'systems', boilerplate: `IDENTIFICATION DIVISION.\nPROGRAM-ID. HELLO.\n` },
  { id: 'eiffel', label: 'Eiffel', shortLabel: 'EIF', extensions: ['.e'], color: '#06b6d4', category: 'systems', boilerplate: `class HELLO\nend\n` },
  { id: 'solidity', label: 'Solidity', shortLabel: 'SOL', extensions: ['.sol'], color: '#cbd5e1', category: 'systems', boilerplate: `// SPDX-License-Identifier: MIT\npragma solidity ^0.8.20;\ncontract App {}\n` },
  { id: 'vb', label: 'Visual Basic', shortLabel: 'VB', extensions: ['.vb'], color: '#818cf8', category: 'systems', boilerplate: `Module Main\n  Sub Main()\n    Console.WriteLine("Hello VB")\n  End Sub\nEnd Module\n` },

  // Scripting & Dynamic
  { id: 'python', label: 'Python', shortLabel: 'PY', extensions: ['.py', '.pyw', '.pyi'], color: '#3776ab', category: 'scripting', boilerplate: `print("Hello Python")\n` },
  { id: 'php', label: 'PHP', shortLabel: 'PHP', extensions: ['.php', '.phtml'], color: '#8b5cf6', category: 'scripting', boilerplate: `<?php\necho "Hello PHP\\n";\n` },
  { id: 'ruby', label: 'Ruby', shortLabel: 'RB', extensions: ['.rb', '.rake', '.gemspec'], color: '#e11d48', category: 'scripting', boilerplate: `puts "Hello Ruby"\n` },
  { id: 'lua', label: 'Lua', shortLabel: 'LUA', extensions: ['.lua'], color: '#60a5fa', category: 'scripting', boilerplate: `print("Hello Lua")\n` },
  { id: 'perl', label: 'Perl', shortLabel: 'PL', extensions: ['.pl', '.pm', '.t'], color: '#93c5fd', category: 'scripting', boilerplate: `print "Hello Perl\\n";\n` },
  { id: 'r', label: 'R', shortLabel: 'R', extensions: ['.r', '.R'], color: '#3b82f6', category: 'scripting', boilerplate: `print("Hello R")\n` },
  { id: 'julia', label: 'Julia', shortLabel: 'JL', extensions: ['.jl'], color: '#a855f7', category: 'scripting', boilerplate: `println("Hello Julia")\n` },
  { id: 'matlab', label: 'MATLAB / Octave', shortLabel: 'MAT', extensions: ['.mat', '.mlx'], color: '#f97316', category: 'scripting', boilerplate: `disp('Hello MATLAB');\n` },
  { id: 'tcl', label: 'Tcl', shortLabel: 'TCL', extensions: ['.tcl'], color: '#38bdf8', category: 'scripting', boilerplate: `puts "Hello Tcl"\n` },
  { id: 'bash', label: 'Bash / Shell', shortLabel: 'SH', extensions: ['.sh', '.bash', '.zsh', '.fish'], color: '#22c55e', category: 'scripting', boilerplate: `#!/usr/bin/env bash\necho "Ready"\n` },
  { id: 'powershell', label: 'PowerShell', shortLabel: 'PS1', extensions: ['.ps1', '.psm1'], color: '#38bdf8', category: 'scripting', boilerplate: `Write-Host "Hello PowerShell"\n` },
  { id: 'bat', label: 'Batch (CMD)', shortLabel: 'BAT', extensions: ['.bat', '.cmd'], color: '#94a3b8', category: 'scripting', boilerplate: `@echo off\necho Hello Windows\n` },
  { id: 'vbscript', label: 'VBScript', shortLabel: 'VBS', extensions: ['.vbs'], color: '#818cf8', category: 'scripting', boilerplate: `MsgBox "Hello"\n` },
  { id: 'nsis', label: 'NSIS Installer', shortLabel: 'NSIS', extensions: ['.nsi', '.nsh'], color: '#94a3b8', category: 'scripting', boilerplate: `Name "App"\n` },
  { id: 'smalltalk', label: 'Smalltalk', shortLabel: 'ST', extensions: ['.st'], color: '#60a5fa', category: 'scripting', boilerplate: `Transcript show: 'Hello'; cr.\n` },
  { id: 'dylan', label: 'Dylan', shortLabel: 'DYL', extensions: ['.dylan'], color: '#f472b6', category: 'scripting', boilerplate: `Module: hello\n` },
  { id: 'jinja2', label: 'Jinja2 Template', shortLabel: 'J2', extensions: ['.j2', '.jinja', '.jinja2'], color: '#ef4444', category: 'scripting', boilerplate: `<h1>Hello {{ name }}</h1>\n` },
  { id: 'velocity', label: 'Apache Velocity', shortLabel: 'VM', extensions: ['.vm'], color: '#f59e0b', category: 'scripting', boilerplate: `#set($name = "World")\nHello $name\n` },
  { id: 'gherkin', label: 'Gherkin / BDD', shortLabel: 'BDD', extensions: ['.feature'], color: '#22c55e', category: 'scripting', boilerplate: `Feature: Login\n  Scenario: Valid credentials\n    Given a user\n` },
  { id: 'sieve', label: 'Sieve Mail Filter', shortLabel: 'SV', extensions: ['.sieve'], color: '#94a3b8', category: 'scripting', boilerplate: `require ["fileinto"];\n` },

  // Functional & Lisp
  { id: 'haskell', label: 'Haskell', shortLabel: 'HS', extensions: ['.hs', '.lhs'], color: '#818cf8', category: 'functional', boilerplate: `main = putStrLn "Hello Haskell"\n` },
  { id: 'elixir', label: 'Elixir', shortLabel: 'EX', extensions: ['.ex', '.exs'], color: '#a855f7', category: 'functional', boilerplate: `IO.puts("Hello Elixir")\n` },
  { id: 'erlang', label: 'Erlang', shortLabel: 'ERL', extensions: ['.erl', '.hrl'], color: '#e11d48', category: 'functional', boilerplate: `-module(hello).\n-export([start/0]).\nstart() -> io:format("Hello~n").\n` },
  { id: 'clojure', label: 'Clojure', shortLabel: 'CLJ', extensions: ['.clj', '.cljs', '.cljc', '.edn'], color: '#4ade80', category: 'functional', boilerplate: `(println "Hello Clojure")\n` },
  { id: 'commonlisp', label: 'Common Lisp', shortLabel: 'LISP', extensions: ['.lisp', '.lsp', '.cl'], color: '#38bdf8', category: 'functional', boilerplate: `(format t "Hello Lisp~%")\n` },
  { id: 'scheme', label: 'Scheme / Racket', shortLabel: 'SCM', extensions: ['.scm', '.ss', '.rkt'], color: '#f472b6', category: 'functional', boilerplate: `(display "Hello Scheme")\n(newline)\n` },
  { id: 'ocaml', label: 'OCaml', shortLabel: 'ML', extensions: ['.ml', '.mli'], color: '#f97316', category: 'functional', boilerplate: `print_endline "Hello OCaml"\n` },
  { id: 'fsharp', label: 'F#', shortLabel: 'FS', extensions: ['.fs', '.fsx', '.fsi'], color: '#38bdf8', category: 'functional', boilerplate: `printfn "Hello F#"\n` },
  { id: 'sml', label: 'Standard ML', shortLabel: 'SML', extensions: ['.sml'], color: '#818cf8', category: 'functional', boilerplate: `val _ = print "Hello SML\\n";\n` },
  { id: 'elm', label: 'Elm', shortLabel: 'ELM', extensions: ['.elm'], color: '#1293d8', category: 'functional', boilerplate: `import Html exposing (text)\nmain = text "Hello Elm"\n` },
  { id: 'factor', label: 'Factor', shortLabel: 'FACT', extensions: ['.factor'], color: '#a855f7', category: 'functional', boilerplate: `"Hello Factor" print\n` },
  { id: 'forth', label: 'Forth', shortLabel: 'FTH', extensions: ['.fth', '.4th'], color: '#94a3b8', category: 'functional', boilerplate: `." Hello Forth" CR\n` },
  { id: 'oz', label: 'Oz', shortLabel: 'OZ', extensions: ['.oz'], color: '#f59e0b', category: 'functional', boilerplate: `{Browse 'Hello Oz'}\n` },
  { id: 'q', label: 'q / kdb+', shortLabel: 'Q', extensions: ['.q'], color: '#06b6d4', category: 'functional', boilerplate: `"Hello q"\n` },
  { id: 'mathematica', label: 'Mathematica / WL', shortLabel: 'WL', extensions: ['.wl', '.nb'], color: '#ef4444', category: 'functional', boilerplate: `Print["Hello Mathematica"]\n` },
  { id: 'yacas', label: 'Yacas CAS', shortLabel: 'YS', extensions: ['.ys'], color: '#94a3b8', category: 'functional', boilerplate: `WriteString("Hello");\n` },
  { id: 'modelica', label: 'Modelica', shortLabel: 'MO', extensions: ['.mo'], color: '#60a5fa', category: 'functional', boilerplate: `model Demo\nend Demo;\n` },
  { id: 'sas', label: 'SAS', shortLabel: 'SAS', extensions: ['.sas'], color: '#3b82f6', category: 'functional', boilerplate: `data test;\n  x = 1;\nrun;\n` },

  // Data, Schema & Query
  { id: 'json', label: 'JSON', shortLabel: 'JSON', extensions: ['.json', '.jsonc', '.json5'], color: '#a3e635', category: 'data', boilerplate: `{\n  "name": "project",\n  "version": "1.0.0"\n}\n` },
  { id: 'yaml', label: 'YAML', shortLabel: 'YAML', extensions: ['.yaml', '.yml'], color: '#facc15', category: 'data', boilerplate: `name: app\nversion: 1.0.0\n` },
  { id: 'toml', label: 'TOML', shortLabel: 'TOML', extensions: ['.toml'], color: '#94a3b8', category: 'data', boilerplate: `[package]\nname = "app"\n` },
  { id: 'csv', label: 'CSV / TSV', shortLabel: 'CSV', extensions: ['.csv', '.tsv'], color: '#4ade80', category: 'data', boilerplate: `id,name,role\n1,Alice,Engineer\n2,Bob,Designer\n` },
  { id: 'sql', label: 'SQL', shortLabel: 'SQL', extensions: ['.sql', '.psql', '.sqlite'], color: '#e879f9', category: 'data', boilerplate: `CREATE TABLE users (id INT, name TEXT, role TEXT);\nINSERT INTO users VALUES (1, 'Ali', 'Dev');\nINSERT INTO users VALUES (2, 'Sara', 'AI');\nSELECT * FROM users;\n` },
  { id: 'graphql', label: 'GraphQL', shortLabel: 'GQL', extensions: ['.graphql', '.gql'], color: '#ec4899', category: 'data', boilerplate: `type Query {\n  hello: String!\n}\n` },
  { id: 'prisma', label: 'Prisma Schema', shortLabel: 'PRSM', extensions: ['.prisma'], color: '#5a67d8', category: 'data', boilerplate: `model User {\n  id Int @id @default(autoincrement())\n  email String @unique\n}\n` },
  { id: 'protobuf', label: 'Protocol Buffers', shortLabel: 'PB', extensions: ['.proto'], color: '#06b6d4', category: 'data', boilerplate: `syntax = "proto3";\nmessage User { string id = 1; }\n` },
  { id: 'cypher', label: 'Cypher (Neo4j)', shortLabel: 'CYP', extensions: ['.cypher', '.cql'], color: '#38bdf8', category: 'data', boilerplate: `MATCH (n:User) RETURN n LIMIT 10;\n` },
  { id: 'sparql', label: 'SPARQL', shortLabel: 'SPQ', extensions: ['.rq', '.sparql'], color: '#a855f7', category: 'data', boilerplate: `SELECT ?s ?p ?o WHERE { ?s ?p ?o } LIMIT 10\n` },
  { id: 'turtle', label: 'RDF Turtle', shortLabel: 'TTL', extensions: ['.ttl'], color: '#4ade80', category: 'data', boilerplate: `@prefix ex: <http://example.org/> .\n` },
  { id: 'pig', label: 'Apache Pig', shortLabel: 'PIG', extensions: ['.pig'], color: '#f472b6', category: 'data', boilerplate: `A = LOAD 'data.csv' USING PigStorage(',');\n` },
  { id: 'xquery', label: 'XQuery', shortLabel: 'XQ', extensions: ['.xq', '.xquery'], color: '#fb923c', category: 'data', boilerplate: `for $x in (1 to 5) return $x\n` },
  { id: 'ebnf', label: 'EBNF Grammar', shortLabel: 'EBNF', extensions: ['.ebnf'], color: '#94a3b8', category: 'data', boilerplate: `expr = term, { "+" , term } ;\n` },
  { id: 'pegjs', label: 'PEG.js Grammar', shortLabel: 'PEG', extensions: ['.pegjs'], color: '#94a3b8', category: 'data', boilerplate: `start = [a-z]+\n` },
  { id: 'idl', label: 'IDL', shortLabel: 'IDL', extensions: ['.idl'], color: '#94a3b8', category: 'data', boilerplate: `interface Hello {};\n` },
  { id: 'fcl', label: 'FCL', shortLabel: 'FCL', extensions: ['.fcl'], color: '#94a3b8', category: 'data', boilerplate: `FUNCTION_BLOCK demo\nEND_FUNCTION_BLOCK\n` },
  { id: 'ecl', label: 'ECL', shortLabel: 'ECL', extensions: ['.ecl'], color: '#94a3b8', category: 'data', boilerplate: `OUTPUT('Hello ECL');\n` },

  // DevOps, Infra & Config
  { id: 'dockerfile', label: 'Dockerfile', shortLabel: 'DOCK', extensions: ['.dockerfile'], color: '#38bdf8', category: 'devops', boilerplate: `FROM node:22-alpine\nWORKDIR /app\nCOPY . .\nCMD ["node", "index.js"]\n` },
  { id: 'makefile', label: 'Makefile', shortLabel: 'MAKE', extensions: ['.mk'], color: '#f59e0b', category: 'devops', boilerplate: `all:\n\t@echo "Building"\n` },
  { id: 'cmake', label: 'CMake', shortLabel: 'CMK', extensions: ['.cmake'], color: '#ef4444', category: 'devops', boilerplate: `cmake_minimum_required(VERSION 3.20)\nproject(app)\n` },
  { id: 'terraform', label: 'Terraform / HCL', shortLabel: 'TF', extensions: ['.tf', '.tfvars', '.hcl'], color: '#7b42bc', category: 'devops', boilerplate: `terraform {\n  required_version = ">= 1.5"\n}\n` },
  { id: 'nginx', label: 'Nginx Config', shortLabel: 'NGX', extensions: ['.nginx'], color: '#22c55e', category: 'devops', boilerplate: `server {\n  listen 80;\n  server_name example.com;\n}\n` },
  { id: 'nginxconf', label: 'Apache / Server Conf', shortLabel: 'CONF', extensions: ['.htaccess'], color: '#f97316', category: 'devops', boilerplate: `RewriteEngine On\n` },
  { id: 'puppet', label: 'Puppet', shortLabel: 'PP', extensions: ['.pp'], color: '#f59e0b', category: 'devops', boilerplate: `notify { 'Hello Puppet': }\n` },
  { id: 'http', label: 'HTTP Request', shortLabel: 'HTTP', extensions: ['.http', '.rest'], color: '#06b6d4', category: 'devops', boilerplate: `GET https://api.example.com/health HTTP/1.1\nAccept: application/json\n` },
  { id: 'ini', label: 'INI / Env / Config', shortLabel: 'CFG', extensions: ['.ini', '.env', '.conf', '.cfg', '.properties'], color: '#94a3b8', category: 'devops', boilerplate: `APP_ENV=development\n` },
  { id: 'diff', label: 'Diff / Patch', shortLabel: 'DIFF', extensions: ['.diff', '.patch'], color: '#4ade80', category: 'devops', boilerplate: `--- a/file.txt\n+++ b/file.txt\n` },

  // Markup, Docs & Graphics
  { id: 'markdown', label: 'Markdown', shortLabel: 'MD', extensions: ['.md', '.mdx', '.markdown'], color: '#94a3b8', category: 'markup', boilerplate: `# Title\n\nWrite markdown here.\n` },
  { id: 'xml', label: 'XML', shortLabel: 'XML', extensions: ['.xml', '.rss', '.atom', '.plist'], color: '#fb923c', category: 'markup', boilerplate: `<?xml version="1.0" encoding="UTF-8"?>\n<root />\n` },
  { id: 'svg', label: 'SVG Graphic', shortLabel: 'SVG', extensions: ['.svg'], color: '#f59e0b', category: 'markup', boilerplate: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120" width="240" height="120">\n  <rect width="240" height="120" rx="16" fill="#0f172a"/>\n  <text x="120" y="66" text-anchor="middle" fill="#38bdf8" font-family="sans-serif" font-size="22" font-weight="600">Koda SVG</text>\n</svg>\n` },
  { id: 'dtd', label: 'DTD', shortLabel: 'DTD', extensions: ['.dtd'], color: '#94a3b8', category: 'markup', boilerplate: `<!ELEMENT note (to,from,body)>\n` },
  { id: 'latex', label: 'LaTeX / TeX', shortLabel: 'TEX', extensions: ['.tex', '.sty', '.cls', '.bib'], color: '#22c55e', category: 'markup', boilerplate: `\\documentclass{article}\n\\begin{document}\nHello LaTeX\n\\end{document}\n` },
  { id: 'textile', label: 'Textile', shortLabel: 'TXTL', extensions: ['.textile'], color: '#94a3b8', category: 'markup', boilerplate: `h1. Heading\n` },
  { id: 'troff', label: 'Troff / Manpage', shortLabel: 'MAN', extensions: ['.man', '.roff', '.1'], color: '#94a3b8', category: 'markup', boilerplate: `.TH DEMO 1\n.SH NAME\n` },

  // Hardware, Assembly & Shaders
  { id: 'verilog', label: 'Verilog / SystemVerilog', shortLabel: 'V', extensions: ['.v', '.sv', '.vh'], color: '#06b6d4', category: 'hardware', boilerplate: `module hello;\n  initial $display("Hello Verilog");\nendmodule\n` },
  { id: 'vhdl', label: 'VHDL', shortLabel: 'VHDL', extensions: ['.vhd', '.vhdl'], color: '#38bdf8', category: 'hardware', boilerplate: `entity hello is\nend hello;\n` },
  { id: 'glsl', label: 'GLSL Shader', shortLabel: 'GLSL', extensions: ['.glsl', '.vert', '.frag', '.comp'], color: '#a855f7', category: 'hardware', boilerplate: `void main() {\n  gl_FragColor = vec4(0.2, 0.7, 1.0, 1.0);\n}\n` },
  { id: 'gas', label: 'Assembly (GAS / x86 / ARM)', shortLabel: 'ASM', extensions: ['.s', '.asm'], color: '#f97316', category: 'hardware', boilerplate: `.global _start\n_start:\n  mov $60, %rax\n` },
  { id: 'z80', label: 'Z80 Assembly', shortLabel: 'Z80', extensions: ['.z80'], color: '#f59e0b', category: 'hardware', boilerplate: `LD A, 42\nHALT\n` },

  // Plain Text
  { id: 'plaintext', label: 'Plain Text', shortLabel: 'TXT', extensions: ['.txt', '.log', '.gitignore', '.editorconfig', '.lock'], color: '#94a3b8', category: 'markup', boilerplate: `` },
];

const LANG_MAP = new Map<LanguageId, LanguageMeta>(LANGUAGES.map((l) => [l.id, l]));

export function getLanguageMeta(id: LanguageId): LanguageMeta {
  return LANG_MAP.get(id) ?? LANG_MAP.get('plaintext')!;
}

export function detectLanguageFromPath(filePath: string): LanguageId {
  const lower = filePath.toLowerCase();
  const base = lower.split('/').pop() || lower;
  if (base === 'dockerfile' || base.startsWith('dockerfile.')) return 'dockerfile';
  if (base === 'makefile' || base === 'gnumakefile') return 'makefile';
  if (base === 'cmakelists.txt') return 'cmake';
  if (base === 'nginx.conf') return 'nginx';
  if (base === '.env' || base.startsWith('.env.')) return 'ini';
  if (base === '.gitignore' || base === '.dockerignore' || base === '.editorconfig') return 'plaintext';
  const dotIdx = base.lastIndexOf('.');
  if (dotIdx === -1) return 'plaintext';
  const ext = base.slice(dotIdx);
  for (const lang of LANGUAGES) {
    if (lang.extensions.includes(ext)) return lang.id;
  }
  return 'plaintext';
}

export function getFileName(filePath: string): string {
  const parts = filePath.split('/');
  return parts[parts.length - 1] || filePath;
}

export function normalizeFilePath(raw: string): string {
  const parts = raw.replace(/\\/g, '/').trim().replace(/^\/+/, '').split('/');
  const out: string[] = [];
  for (const seg of parts) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      if (out.length > 0) out.pop();
      continue;
    }
    out.push(seg);
  }
  return out.join('/');
}

@echo off
echo Building MiniLang interpreter v2.0...

if not exist build mkdir build

echo Compiling library sources...
g++ -std=c++17 -O2 -c -I src src/token.cpp -o build/token.o
if errorlevel 1 exit /b 1
g++ -std=c++17 -O2 -c -I src src/json.cpp -o build/json.o
if errorlevel 1 exit /b 1
g++ -std=c++17 -O2 -c -I src src/macro.cpp -o build/macro.o
if errorlevel 1 exit /b 1
g++ -std=c++17 -O2 -c -I src src/lexer.cpp -o build/lexer.o
if errorlevel 1 exit /b 1
g++ -std=c++17 -O2 -c -I src src/ast.cpp -o build/ast.o
if errorlevel 1 exit /b 1
g++ -std=c++17 -O2 -c -I src src/parser.cpp -o build/parser.o
if errorlevel 1 exit /b 1
g++ -std=c++17 -O2 -c -I src src/semantic.cpp -o build/semantic.o
if errorlevel 1 exit /b 1
g++ -std=c++17 -O2 -c -I src src/ir.cpp -o build/ir.o
if errorlevel 1 exit /b 1
g++ -std=c++17 -O2 -c -I src src/interpreter.cpp -o build/interpreter.o
if errorlevel 1 exit /b 1

echo Linking main executable...
g++ -std=c++17 -O2 -c -I src src/main.cpp -o build/main.o
if errorlevel 1 exit /b 1
g++ build/token.o build/json.o build/macro.o build/lexer.o build/ast.o build/parser.o build/semantic.o build/ir.o build/interpreter.o build/main.o -o build/minilang.exe -static
if errorlevel 1 exit /b 1

echo Building tests...
g++ -std=c++17 -O2 -c -I src tests/test_main.cpp -o build/test_main.o
if errorlevel 1 exit /b 1
g++ build/token.o build/json.o build/macro.o build/lexer.o build/ast.o build/parser.o build/semantic.o build/ir.o build/interpreter.o build/test_main.o -o build/minilang_tests.exe -static
if errorlevel 1 exit /b 1

echo Done! Binaries in build/

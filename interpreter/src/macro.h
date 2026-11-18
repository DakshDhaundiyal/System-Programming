#pragma once
#include <string>
#include <vector>
#include <unordered_map>

struct MNTEntry {
    int index;
    std::string name;
    std::vector<std::string> params;
    int mdtIndex;
    int line;
};

struct MDTEntry {
    int index;
    std::string line;
};

struct ALAMapping {
    int index;
    std::string formal;
    std::string actual;
};

struct ALAEntry {
    std::string macroName;
    int line;
    std::vector<ALAMapping> mappings;
};

struct MacroError {
    std::string type;
    std::string message;
    int line;
    int col;
};

class MacroPreprocessor {
public:
    MacroPreprocessor();

    std::string process(const std::string& source);

    const std::vector<MNTEntry>& getMNT() const { return mnt_; }
    const std::vector<MDTEntry>& getMDT() const { return mdt_; }
    const std::vector<ALAEntry>& getALA() const { return ala_; }
    const std::vector<MacroError>& getErrors() const { return errors_; }
    bool hasErrors() const { return !errors_.empty(); }
    int getExpansionCount() const { return expansionCount_; }

private:
    std::vector<MNTEntry> mnt_;
    std::vector<MDTEntry> mdt_;
    std::vector<ALAEntry> ala_;
    std::vector<MacroError> errors_;
    std::unordered_map<std::string, int> macroLookup_; // name -> mnt index
    int expansionCount_;

    static std::string trim(const std::string& s);
    static std::vector<std::string> splitLines(const std::string& s);
    static std::vector<std::string> splitArgs(const std::string& s);
    static std::string replaceIdentifierToken(const std::string& line, const std::string& target, const std::string& replacement);
    static std::string substitutePositional(const std::string& line, const std::vector<std::string>& actuals);

    bool parseMacroHeader(const std::string& trimmed, int lineNum, std::string& name, std::vector<std::string>& params);
    bool matchMacroInvocation(const std::string& trimmed, std::string& name, std::vector<std::string>& args, bool& hasParens);
    void expandMacro(const std::string& name, const std::vector<std::string>& args, int callLine, int depth, std::vector<std::string>& outLines);
};

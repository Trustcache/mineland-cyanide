# Prints the reason and call stack of the first SpringBoard crash report.
import glob, json, sys
files = sorted(glob.glob(sys.argv[1] + "/SpringBoard*.ips"))
print(len(files), "crash report(s)")
if files:
    d = json.loads(open(files[0]).read().split("\n", 1)[1])
    name = lambda f: "%-28s %s +%s" % (d["usedImages"][f["imageIndex"]].get("name"), f.get("symbol", hex(f["imageOffset"])), f.get("symbolLocation", ""))
    print(d.get("exception"), d.get("termination"), d.get("asi"))
    for f in d.get("lastExceptionBacktrace", [])[:25]: print("  exception", name(f))
    for f in d["threads"][d["faultingThread"]]["frames"][:30]: print("  crashed  ", name(f))

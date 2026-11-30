# Builds stage.html: the template plus the live app's <style> block from static/index.html.
# Usage: python3 make_stage.py /path/to/robodad-main-checkout
import sys, os
root = sys.argv[1]; here = os.path.dirname(os.path.abspath(__file__))
s = open(os.path.join(root, "static/index.html")).read()
style = s[s.index("<style>") + 7:s.index("</style>")]
t = open(os.path.join(here, "stage.template.html")).read()
os.makedirs(os.path.join(here, "render"), exist_ok=True)
open(os.path.join(here, "render/stage.html"), "w").write(t.replace("/*APP_STYLE*/", style))

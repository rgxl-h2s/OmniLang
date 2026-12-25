(() => {
  const lessons = window.OmniLessons;
  const lessonList = document.querySelector("#lesson-list");
  const search = document.querySelector("#lesson-search");
  const editor = document.querySelector("#code-editor");
  const input = document.querySelector("#program-input");
  const output = document.querySelector("#console-output");
  const status = document.querySelector("#run-status");
  const completed = new Set();
  let activeLesson = 0;
  let currentFilter = "";

  function renderLessonList() {
    lessonList.replaceChildren();
    let activeModule = "";
    lessons.forEach(([module, title], index) => {
      if (!`${module} ${title}`.toLowerCase().includes(currentFilter)) return;
      if (module !== activeModule) {
        activeModule = module;
        const heading = document.createElement("div");
        heading.className = "module-title";
        heading.textContent = module;
        lessonList.append(heading);
      }
      const button = document.createElement("button");
      button.type = "button";
      button.className = `lesson-link${index === activeLesson ? " active" : ""}${completed.has(index) ? " completed" : ""}`;
      const number = document.createElement("span");
      number.className = "lesson-index";
      number.textContent = completed.has(index) ? "✓" : String(index + 1).padStart(2, "0");
      const label = document.createElement("span");
      label.textContent = title;
      button.append(number, label);
      button.addEventListener("click", () => selectLesson(index));
      lessonList.append(button);
    });
  }

  function selectLesson(index) {
    activeLesson = index;
    const [module, title, summary, code] = lessons[index];
    document.querySelector("#lesson-module").textContent = module;
    document.querySelector("#lesson-number").textContent = `Lesson ${String(index + 1).padStart(2, "0")} / ${lessons.length}`;
    document.querySelector("#lesson-title").textContent = title;
    document.querySelector("#lesson-summary").textContent = summary;
    document.querySelector("#lesson-code").textContent = code;
    editor.value = code;
    const markButton = document.querySelector("#mark-complete");
    markButton.textContent = completed.has(index) ? "Completed ✓" : "Mark complete";
    markButton.classList.toggle("secondary", !completed.has(index));
    markButton.classList.toggle("primary", completed.has(index));
    document.querySelector("#previous-lesson").disabled = index === 0;
    document.querySelector("#next-lesson").textContent = index === lessons.length - 1 ? "Course complete ✓" : "Next lesson →";
    document.querySelector("#next-lesson").disabled = index === lessons.length - 1;
    renderLessonList();
  }

  function showMessage(message, className = "") {
    const line = document.createElement("div");
    line.textContent = message;
    if (className) line.className = className;
    output.append(line);
  }

  function runCode() {
    output.replaceChildren();
    status.textContent = "Running";
    const inputLines = input.value.split(/\r?\n/);
    let lineIndex = 0;
    try {
      const runtime = new window.OmniRuntime.OmniInterpreter(
        (text) => showMessage(text),
        () => {
          if (lineIndex >= inputLines.length) {
            throw new window.OmniRuntime.OmniError("No console input is available. Add one line to Program input for each input() call.");
          }
          return inputLines[lineIndex++];
        },
      );
      runtime.run(editor.value);
      status.textContent = "Finished";
    } catch (error) {
      showMessage(`Error: ${error.message}`, "console-error");
      status.textContent = "Stopped";
    }
    output.scrollTop = output.scrollHeight;
  }

  search.addEventListener("input", () => {
    currentFilter = search.value.trim().toLowerCase();
    renderLessonList();
  });
  document.querySelector("#mark-complete").addEventListener("click", () => {
    completed.add(activeLesson);
    selectLesson(activeLesson);
    document.querySelector("#progress-count").textContent = completed.size;
    document.querySelector("#progress-bar").value = completed.size;
  });
  document.querySelector("#previous-lesson").addEventListener("click", () => {
    if (activeLesson > 0) selectLesson(activeLesson - 1);
  });
  document.querySelector("#next-lesson").addEventListener("click", () => {
    if (activeLesson < lessons.length - 1) selectLesson(activeLesson + 1);
  });
  document.querySelector("#run-code").addEventListener("click", runCode);
  document.querySelector("#reset-code").addEventListener("click", () => {
    editor.value = lessons[activeLesson][3];
    status.textContent = "Ready";
  });
  document.querySelector("#clear-console").addEventListener("click", () => {
    output.replaceChildren();
    status.textContent = "Ready";
  });
  editor.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      runCode();
    }
    if (event.key === "Tab") {
      event.preventDefault();
      const start = editor.selectionStart;
      const end = editor.selectionEnd;
      editor.setRangeText("    ", start, end, "end");
    }
  });

  document.querySelector("#lesson-count").textContent = `${lessons.length} guided lessons`;
  document.querySelector("#progress-count").textContent = "0";
  document.querySelector(".lesson-progress span").textContent = ` / ${lessons.length} done`;
  selectLesson(0);
})();

import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import api from "../api";

const statusClass = {
  "To do": "bg-[#5d6970]",
  "In progress": "bg-[#2d527c]",
  Done: "bg-[#2f865c]",
};

const TaskDetails = () => {
  const { taskId } = useParams();
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [customPrompt, setCustomPrompt] = useState("");
  const [summaryRequest, setSummaryRequest] = useState({
    taskId: null,
    isLoading: false,
    result: "",
    error: "",
  });
  const [request, setRequest] = useState({
    taskId: null,
    task: null,
    error: "",
  });

  useEffect(() => {
    let isCurrentRequest = true;

    api
      .get(`/api/tasks/${taskId}`)
      .then(({ data }) => {
        if (isCurrentRequest) {
          setRequest({ taskId, task: data, error: "" });
        }
      })
      .catch((requestError) => {
        if (isCurrentRequest) {
          setRequest({
            taskId,
            task: null,
            error:
              requestError.response?.data?.message ??
              "Unable to load task details.",
          });
        }
      });

    return () => {
      isCurrentRequest = false;
    };
  }, [taskId]);

  const handleAttachmentUpload = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    setUploadError("");
    setIsUploading(true);

    try {
      const { data } = await api.post(
        `/api/tasks/${taskId}/attachments`,
        new FormData(form)
      );
      setRequest((current) =>
        current.taskId === taskId
          ? { ...current, task: data.task, error: "" }
          : current
      );
      form.reset();
    } catch (requestError) {
      setUploadError(
        requestError.response?.data?.message ??
          "Unable to upload attachments."
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleSummarizeTask = async (event) => {
    event.preventDefault();
    setSummaryRequest({
      taskId,
      isLoading: true,
      result: "",
      error: "",
    });

    try {
      const { data } = await api.post(`/api/ai/analyse/${taskId}`, {
        prompt: customPrompt,
      });
      setSummaryRequest({
        taskId,
        isLoading: false,
        result: data.result,
        error: "",
      });
    } catch (requestError) {
      setSummaryRequest({
        taskId,
        isLoading: false,
        result: "",
        error:
          requestError.response?.data?.message ??
          "Unable to summarize this task.",
      });
    }
  };

  const isCurrentTask = request.taskId === taskId;
  const task = isCurrentTask ? request.task : null;
  const error = isCurrentTask ? request.error : "";
  const loading = !isCurrentTask;
  const isCurrentSummary = summaryRequest.taskId === taskId;
  const summary = isCurrentSummary ? summaryRequest : null;

  return (
    <main className="mx-auto max-w-4xl px-8 py-8 max-sm:px-4">
      <Link
        to="/tasks"
        className="mb-6 inline-flex rounded-md text-sm font-medium text-[#315477] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#203b5e]"
      >
        Back to tasks
      </Link>

      {loading ? (
        <p className="mt-5 text-sm text-zinc-600">Loading task...</p>
      ) : error ? (
        <p className="mt-5 rounded-lg bg-red-50 p-4 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : task ? (
        <article className="mt-5 rounded-[10px] border-2 border-[#929db0] bg-white p-6 sm:p-8">
          <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
            <h1 className="text-2xl font-semibold text-[#203b5e]">
              {task.title}
            </h1>
            <span
              className={`rounded-xl px-4 py-1.5 text-xs font-semibold text-white ${
                statusClass[task.status] ?? "bg-[#5d6970]"
              }`}
            >
              {task.status}
            </span>
          </div>

          <dl className="grid gap-6 border-t border-[#d6dce5] pt-5">
            <div>
              <dt className="mb-2 text-sm font-semibold text-[#203b5e]">
                Description
              </dt>
              <dd className="whitespace-pre-wrap text-sm leading-6 text-[#46566d]">
                {task.description || "No description provided."}
              </dd>
            </div>
            <div>
              <dt className="mb-2 text-sm font-semibold text-[#203b5e]">
                Owner
              </dt>
              <dd className="text-sm text-[#46566d]">
                {task.owner || "Unassigned"}
              </dd>
            </div>
            <div>
              <dt className="mb-2 text-sm font-semibold text-[#203b5e]">
                Attachments
              </dt>
              <dd>
                {task.attachments?.length ? (
                  <ul className="grid gap-4 sm:grid-cols-2">
                    {task.attachments.map((attachment) => (
                      <li
                        key={attachment._id}
                        className="overflow-hidden rounded-lg border border-[#d6dce5] p-3"
                      >
                        {attachment.resourceType === "image" && (
                          <a
                            href={attachment.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open ${attachment.name}`}
                          >
                            <img
                              src={attachment.url}
                              alt={attachment.name}
                              loading="lazy"
                              className="mb-2 max-h-64 w-full rounded-md object-contain"
                            />
                          </a>
                        )}
                        <a
                          href={attachment.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm text-[#315477] underline hover:text-[#203b5e]"
                        >
                          {attachment.name}
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-[#65758b]">
                    No attachments uploaded yet.
                  </p>
                )}
              </dd>
            </div>
          </dl>

          <section
            aria-labelledby="task-summary-heading"
            className="mt-8 border-t border-[#d6dce5] pt-5"
          >
            <h2
              id="task-summary-heading"
              className="mb-3 text-lg font-semibold text-[#203b5e]"
            >
              Task summary
            </h2>
            <form onSubmit={handleSummarizeTask}>
              <label
                htmlFor="summary-prompt"
                className="mb-2 block text-sm font-semibold text-[#203b5e]"
              >
                Custom prompt
              </label>
              <textarea
                id="summary-prompt"
                value={customPrompt}
                onChange={(event) => setCustomPrompt(event.target.value)}
                placeholder="Leave blank to use the default prompt."
                rows={3}
                className="w-full rounded-lg border border-[#cbd4e1] px-3 py-2 text-sm text-[#46566d] placeholder:text-[#8290a3] focus:border-[#315477] focus:outline-none focus:ring-2 focus:ring-[#315477]/20"
              />
              <button
                type="submit"
                disabled={summary?.isLoading}
                className="mt-3 rounded-lg bg-[#203b5e] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#182f4d] disabled:cursor-not-allowed disabled:opacity-65"
              >
                {summary?.isLoading ? "Summarizing..." : "Summarize Task"}
              </button>
            </form>
            {summary?.error && (
              <p className="mt-4 text-sm text-red-700" role="alert">
                {summary.error}
              </p>
            )}
            {summary?.result && (
              <div
                aria-live="polite"
                className="mt-5 rounded-lg border border-[#cbd8e8] bg-[#f4f7fb] p-4"
              >
                <h3 className="mb-2 text-sm font-semibold text-[#203b5e]">
                  Summary
                </h3>
                <p className="whitespace-pre-wrap text-sm leading-6 text-[#46566d]">
                  {summary.result}
                </p>
              </div>
            )}
          </section>

          <form
            onSubmit={handleAttachmentUpload}
            className="mt-8 border-t border-[#d6dce5] pt-5"
          >
            <label
              htmlFor="attachments"
              className="mb-2 block text-sm font-semibold text-[#203b5e]"
            >
              Add documents
            </label>
            <input
              id="attachments"
              name="attachments"
              type="file"
              multiple
              required
              accept="image/jpeg,image/png,image/gif,image/webp,image/avif"
              className="block w-full text-sm text-[#46566d] file:mr-4 file:rounded-md file:border-0 file:bg-[#dce5f0] file:px-4 file:py-2 file:font-semibold file:text-[#203b5e] hover:file:bg-[#cbd8e8]"
            />
            <p className="mt-2 text-xs text-[#65758b]">
              JPEG, PNG, GIF, WebP, or AVIF images. Up to 5 images, 10 MB each.
            </p>
            {uploadError && (
              <p className="mt-3 text-sm text-red-700" role="alert">
                {uploadError}
              </p>
            )}
            <button
              type="submit"
              disabled={isUploading}
              className="mt-4 rounded-lg bg-[#203b5e] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#182f4d] disabled:cursor-not-allowed disabled:opacity-65"
            >
              {isUploading ? "Uploading..." : "Upload attachments"}
            </button>
          </form>
        </article>
      ) : (
        <p className="mt-5 text-sm text-zinc-600">Task not found.</p>
      )}
    </main>
  );
};

export default TaskDetails;

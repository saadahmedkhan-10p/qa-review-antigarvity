"use client";

import { useAuth } from "@/context/AuthContext";
import { useEffect, useState } from "react";
import { getReviewerProjects, updateReviewStatus } from "@/app/actions/reviewer";
import { format } from "date-fns";
import Link from "next/link";
import toast from "react-hot-toast";
import { CalendarLinksDropdown } from "@/components/CalendarLinksDropdown";
import { Video } from "lucide-react";

type ProjectWithReviews = any;

function safeFormatDate(dateVal: any, formatStr: string): string | null {
    if (!dateVal) return null;
    try {
        const d = new Date(dateVal);
        if (isNaN(d.getTime())) return null;
        return format(d, formatStr);
    } catch {
        return null;
    }
}

export default function ReviewerDashboard() {
    const { user, loading: authLoading } = useAuth();
    const [projects, setProjects] = useState<ProjectWithReviews[]>([]);
    const [loading, setLoading] = useState(true);

    // State for staged actions (status, reason, date, time, meetingLink) per review
    const [stagedActions, setStagedActions] = useState<Record<string, { status: string, reason?: string, date?: string, time?: string, meetingLink?: string }>>({});
    const [activeType, setActiveType] = useState<'ALL' | 'MANUAL' | 'AUTOMATION_WEB' | 'AUTOMATION_MOBILE' | 'API' | 'DESKTOP'>('ALL');

    const loadData = async () => {
        if (!authLoading && user?.id) {
            try {
                // H-04: ID is no longer passed — derived from session server-side
                const projectData = await getReviewerProjects();
                setProjects(projectData);
            } catch (error) {
                console.error("Error loading reviewer data:", error);
            } finally {
                setLoading(false);
            }
        } else if (!authLoading && !user) {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, [user, authLoading]);

    const handleStagedChange = (reviewId: string, updates: any) => {
        setStagedActions(prev => ({
            ...prev,
            [reviewId]: { ...prev[reviewId], ...updates }
        }));
    };

    const handleConfirmAction = async (reviewId: string) => {
        const action = stagedActions[reviewId];
        if (!action) return;

        const { status, reason, date, time, meetingLink } = action;

        let scheduledDateObj: Date | undefined = undefined;
        if (status === 'SCHEDULED') {
            const currentProject = projects.find((p: any) => p.reviews?.some((r: any) => r.id === reviewId));
            const currentReview = currentProject?.reviews?.find((r: any) => r.id === reviewId);

            const finalDate = date !== undefined ? date : (currentReview?.scheduledDate ? safeFormatDate(currentReview.scheduledDate, 'yyyy-MM-dd') : "");
            const finalTime = time !== undefined ? time : (currentReview?.scheduledDate ? safeFormatDate(currentReview.scheduledDate, 'HH:mm') : "");

            if (!finalDate || !finalDate.trim()) {
                toast.error("Please select a date for scheduling");
                return;
            }
            if (!finalTime || !finalTime.trim()) {
                toast.error("Please select a time for scheduling");
                return;
            }
            const timeParts = finalTime.split(":");
            if (timeParts.length < 2 || timeParts.some(p => p.trim() === '' || isNaN(Number(p)))) {
                toast.error("Please select a valid time for scheduling");
                return;
            }
            const [hours, minutes] = timeParts.map(Number);
            const dateParts = finalDate.split("-");
            if (dateParts.length < 3 || dateParts.some(p => p.trim() === '' || isNaN(Number(p)))) {
                toast.error("Please select a valid date for scheduling");
                return;
            }
            const [year, month, day] = dateParts.map(Number);

            if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
                toast.error("Please enter a valid time");
                return;
            }

            scheduledDateObj = new Date(year, month - 1, day, hours, minutes, 0, 0);
            if (isNaN(scheduledDateObj.getTime())) {
                toast.error("Invalid scheduled date or time");
                return;
            }
        }

        if (['DEFERRED', 'ON_HOLD', 'PROJECT_ENDED'].includes(status) && !reason?.trim()) {
            toast.error("Please provide a reason/comment");
            return;
        }

        try {
            const userTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Karachi';
            await updateReviewStatus(reviewId, status, {
                reason,
                date: scheduledDateObj,
                timeZone: userTimeZone,
                meetingLink
            });
            toast.success(`Review updated to ${status.replace('_', ' ')}`);

            setStagedActions(prev => {
                const next = { ...prev };
                delete next[reviewId];
                return next;
            });
            await loadData();
        } catch (error) {
            toast.error("Failed to update review");
            console.error(error);
        }
    };

    if (authLoading || loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 transition-colors duration-200">
                <div className="text-center">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600 mx-auto"></div>
                    <p className="mt-4 text-gray-600 dark:text-gray-400 font-medium">Loading dashboard...</p>
                </div>
            </div>
        );
    }

    if (!user) return null;
    const filteredProjects = projects.filter((p: any) =>
        activeType === 'ALL' || p.type === activeType
    );

    return (
        <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-8 transition-colors duration-200">
            <div className="max-w-7xl mx-auto">
                <div className="mb-10 flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6">
                    <div>
                        <h1 className="text-4xl font-black text-gray-900 dark:text-white tracking-tight">Reviewer Dashboard</h1>
                        <p className="text-gray-600 dark:text-gray-400 mt-2 text-lg">Manage and conduct your assigned QA reviews</p>
                    </div>

                    <div className="overflow-x-auto sm:overflow-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden w-full lg:w-auto">
                        <div className="flex bg-gray-200 dark:bg-gray-800 p-1 rounded-xl shadow-inner transition-colors w-max">
                            <button
                                onClick={() => setActiveType('ALL')}
                                className={`px-4 sm:px-6 py-2 text-xs sm:text-sm font-black rounded-lg transition-all ${activeType === 'ALL'
                                    ? 'bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-400 shadow-sm'
                                    : 'text-gray-700 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'}`}
                            >
                                ALL
                            </button>
                            <button
                                onClick={() => setActiveType('MANUAL')}
                                className={`px-4 sm:px-6 py-2 text-xs sm:text-sm font-black rounded-lg transition-all ${activeType === 'MANUAL'
                                    ? 'bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-400 shadow-sm'
                                    : 'text-gray-700 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'}`}
                            >
                                MANUAL
                            </button>
                            <button
                                onClick={() => setActiveType('AUTOMATION_WEB')}
                                className={`px-4 sm:px-6 py-2 text-xs sm:text-sm font-black rounded-lg transition-all ${activeType === 'AUTOMATION_WEB'
                                    ? 'bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-400 shadow-sm'
                                    : 'text-gray-700 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'}`}
                            >
                                WEB AUTO
                            </button>
                            <button
                                onClick={() => setActiveType('AUTOMATION_MOBILE')}
                                className={`px-4 sm:px-6 py-2 text-xs sm:text-sm font-black rounded-lg transition-all ${activeType === 'AUTOMATION_MOBILE'
                                    ? 'bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-400 shadow-sm'
                                    : 'text-gray-700 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'}`}
                            >
                                MOB AUTO
                            </button>
                            <button
                                onClick={() => setActiveType('API')}
                                className={`px-4 sm:px-6 py-2 text-xs sm:text-sm font-black rounded-lg transition-all ${activeType === 'API'
                                    ? 'bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-400 shadow-sm'
                                    : 'text-gray-700 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'}`}
                            >
                                API
                            </button>
                            <button
                                onClick={() => setActiveType('DESKTOP')}
                                className={`px-4 sm:px-6 py-2 text-xs sm:text-sm font-black rounded-lg transition-all ${activeType === 'DESKTOP'
                                    ? 'bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-400 shadow-sm'
                                    : 'text-gray-700 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'}`}
                            >
                                DESKTOP
                            </button>
                        </div>
                    </div>
                </div>

                <div className="space-y-12">
                    <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-xl overflow-hidden border border-gray-100 dark:border-gray-700/50 transition-colors">
                        <div className="px-8 py-6 border-b border-gray-100 dark:border-gray-700 flex justify-between items-center bg-gray-50/50 dark:bg-gray-800/30">
                            <h2 className="text-2xl font-black text-gray-800 dark:text-white tracking-tight">Assigned Projects ({filteredProjects.length})</h2>
                        </div>
                        <div className="overflow-x-auto">
                            {filteredProjects.length === 0 ? (
                                <p className="p-12 text-gray-400 dark:text-gray-500 text-center text-lg font-medium italic">No assigned projects found.</p>
                            ) : (
                                <table className="min-w-full divide-y divide-gray-100 dark:divide-gray-700">
                                    <thead className="bg-gray-50/30 dark:bg-gray-800/20">
                                        <tr>
                                            <th className="px-8 py-4 text-left text-xs font-black text-gray-700 dark:text-gray-500 uppercase tracking-widest">Project / Type / Form</th>
                                            <th className="px-8 py-4 text-left text-xs font-black text-gray-700 dark:text-gray-500 uppercase tracking-widest">Lead / QA Contact</th>
                                            <th className="px-8 py-4 text-left text-xs font-black text-gray-700 dark:text-gray-500 uppercase tracking-widest">Status</th>
                                            <th className="px-8 py-4 text-left text-xs font-black text-gray-700 dark:text-gray-500 uppercase tracking-widest">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-50 dark:divide-gray-700/50">
                                        {filteredProjects.map((project: any) => {
                                            const review = project.reviews?.[0];
                                            const isSecondary = project.secondaryReviewerId === user.id;

                                            // If there's no review record yet
                                            if (!review) {
                                                return (
                                                    <tr key={project.id} className="hover:bg-gray-50/50 dark:hover:bg-gray-700/20 transition-colors">
                                                        <td className="px-8 py-6">
                                                            <div className="flex items-center gap-2">
                                                                <div className="text-base font-bold text-gray-900 dark:text-white">{project.name}</div>
                                                                {isSecondary && (
                                                                    <span className="px-1.5 py-0.5 text-[10px] bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300 font-black rounded uppercase">Secondary</span>
                                                                )}
                                                            </div>
                                                            <div className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold">{project.type}</div>
                                                        </td>
                                                        <td className="px-8 py-6">
                                                            <div className="text-sm font-medium text-gray-800 dark:text-gray-300">L: {project.lead?.name || 'N/A'}</div>
                                                            <div className="text-sm text-gray-700 dark:text-gray-500">QC: {project.contactPerson?.name || 'N/A'}</div>
                                                        </td>
                                                        <td className="px-8 py-6">
                                                            <span className="px-3 py-1 text-[10px] rounded-full font-black uppercase tracking-wider bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-400">
                                                                Awaiting Review Cycle
                                                            </span>
                                                        </td>
                                                        <td className="px-8 py-6 text-gray-400 dark:text-gray-500 text-xs italic">
                                                            No active review cycle
                                                        </td>
                                                    </tr>
                                                );
                                            }

                                            // If there is an active/completed review record
                                            const staged = stagedActions[review.id];
                                            const currentStatus = staged?.status || review.status;
                                            const isScheduled = review.status === 'SCHEDULED';
                                            const isPending = review.status === 'PENDING';
                                            const isTerminal = ["SUBMITTED", "DEFERRED", "ON_HOLD", "PROJECT_ENDED", "NOT_COMPLETED"].includes(review.status);
                                            const isPrimaryReviewer = review.status !== 'SUBMITTED' ? (project.reviewerId === user.id || review.reviewerId === user.id) : review.reviewerId === user.id;
                                            const allowStatusChange = (isPending || isScheduled) && isPrimaryReviewer;

                                            return (
                                                <tr key={project.id} className="hover:bg-gray-50/50 dark:hover:bg-gray-700/20 transition-colors">
                                                    <td className="px-8 py-6">
                                                        <div className="flex items-center gap-2">
                                                            <div className="text-base font-bold text-gray-900 dark:text-white">{project.name}</div>
                                                            {isSecondary && (
                                                                <span className="px-1.5 py-0.5 text-[10px] bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300 font-black rounded uppercase">Secondary</span>
                                                            )}
                                                        </div>
                                                        <div className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold mb-1">{project.type}</div>
                                                        <div className="text-xs text-gray-500 dark:text-gray-400 font-medium italic">{review.form?.title}</div>
                                                    </td>
                                                    <td className="px-8 py-6">
                                                        <div className="text-sm font-medium text-gray-800 dark:text-gray-300">L: {project.lead?.name || 'N/A'}</div>
                                                        <div className="text-sm text-gray-700 dark:text-gray-500">QC: {project.contactPerson?.name || 'N/A'}</div>
                                                    </td>
                                                    <td className="px-8 py-6">
                                                        <div className="flex flex-col gap-1 items-start">
                                                            <span className={`px-3 py-1 text-[10px] rounded-full font-black uppercase tracking-wider ${
                                                                review.status === 'SCHEDULED' ? 'bg-blue-200 text-blue-900 dark:bg-blue-900/40 dark:text-blue-300' :
                                                                review.status === 'PENDING' ? 'bg-amber-200 text-amber-900 dark:bg-amber-900/40 dark:text-amber-300' :
                                                                review.status === 'SUBMITTED' ? 'bg-green-200 text-green-900 dark:bg-green-900/40 dark:text-green-300' :
                                                                review.status === 'DEFERRED' ? 'bg-orange-200 text-orange-900 dark:bg-orange-900/40 dark:text-orange-300' :
                                                                review.status === 'ON_HOLD' ? 'bg-purple-200 text-purple-900 dark:bg-purple-900/40 dark:text-purple-300' :
                                                                review.status === 'NOT_COMPLETED' ? 'bg-orange-200 text-orange-900 dark:bg-orange-900/40 dark:text-orange-300' :
                                                                'bg-red-200 text-red-900 dark:bg-red-900/40 dark:text-red-300'
                                                            }`}>
                                                                {review.status?.replace('_', ' ')}
                                                            </span>
                                                            {review.scheduledDate && safeFormatDate(review.scheduledDate, 'MMM d, yyyy') && (
                                                                <div className="text-[10px] text-gray-700 dark:text-gray-400 font-bold uppercase tracking-tight flex items-center gap-1 flex-wrap">
                                                                    <span>SCH: {safeFormatDate(review.scheduledDate, 'MMM d, yyyy')}</span>
                                                                    <span className="text-indigo-600 dark:text-indigo-400 font-extrabold">({safeFormatDate(review.scheduledDate, 'h:mm a')})</span>
                                                                </div>
                                                            )}
                                                            {review.submittedDate && safeFormatDate(review.submittedDate, 'MMM d, yyyy') && (
                                                                <div className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold uppercase tracking-tight">
                                                                    SUB: {safeFormatDate(review.submittedDate, 'MMM d, yyyy')}
                                                                </div>
                                                            )}
                                                            {isTerminal && review.status === 'SUBMITTED' && (
                                                                <span className={`px-2 py-0.5 mt-1 text-[9px] font-black uppercase rounded border ${
                                                                    review.healthStatus === 'On Track' ? 'bg-green-100 text-green-900 border-green-300 dark:bg-green-900/20 dark:text-green-400' :
                                                                    review.healthStatus === 'Slightly Challenged' ? 'bg-yellow-100 text-yellow-900 border-yellow-300 dark:bg-yellow-900/20 dark:text-yellow-400' :
                                                                    review.healthStatus === 'Critical' ? 'bg-red-100 text-red-900 border-red-300 dark:bg-red-900/20 dark:text-red-400' :
                                                                    'bg-red-200 text-red-950 border-red-400 dark:bg-red-900/40 dark:text-red-300'
                                                                }`}>
                                                                    {review.healthStatus}
                                                                </span>
                                                            )}
                                                            {isTerminal && review.status !== 'SUBMITTED' && (
                                                                <div className="text-xs font-medium text-gray-500 dark:text-gray-400 italic max-w-xs break-words mt-1">
                                                                    Reason: {
                                                                        review.status === 'DEFERRED' ? (review.deferredReason || 'No reason provided') :
                                                                        review.status === 'ON_HOLD' ? (review.onHoldReason || 'No reason provided') :
                                                                        review.status === 'PROJECT_ENDED' ? (review.endedReason || 'No reason provided') :
                                                                        review.status === 'NOT_COMPLETED' ? (review.notCompletedReason || 'No reason provided') : '-'
                                                                    }
                                                                </div>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="px-8 py-6">
                                                        <div className="flex flex-col gap-3 max-w-[240px]">
                                                            {/* If review is pending or scheduled, allow status updates */}
                                                            {allowStatusChange ? (
                                                                <div className="flex items-center gap-2">
                                                                    <select
                                                                        value={currentStatus}
                                                                        onChange={(e) => {
                                                                            const nextStatus = e.target.value;
                                                                            const updates: any = { status: nextStatus };
                                                                            if (nextStatus === 'SCHEDULED') {
                                                                                if (review.scheduledDate) {
                                                                                    updates.date = safeFormatDate(review.scheduledDate, 'yyyy-MM-dd') || "";
                                                                                    updates.time = safeFormatDate(review.scheduledDate, 'HH:mm') || "";
                                                                                } else {
                                                                                    updates.date = "";
                                                                                    updates.time = "";
                                                                                }
                                                                                if (review.meetingLink) {
                                                                                    updates.meetingLink = review.meetingLink;
                                                                                }
                                                                            }
                                                                            handleStagedChange(review.id, updates);
                                                                        }}
                                                                        className="flex-1 text-xs font-bold border-2 border-gray-300 dark:border-gray-700 rounded-xl p-2 bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:border-indigo-500 outline-none"
                                                                    >
                                                                        <option value={isScheduled ? "SCHEDULED" : "PENDING"}>
                                                                            {isScheduled ? "SCHEDULED (Change Status)" : "-- SELECT STATUS --"}
                                                                        </option>
                                                                        {isScheduled && <option value="PENDING">Reset to Pending</option>}
                                                                        <option value="SCHEDULED">{isScheduled ? "Reschedule Date/Time" : "Schedule Review"}</option>
                                                                        <option value="DEFERRED">Defer</option>
                                                                        <option value="ON_HOLD">Hold</option>
                                                                        <option value="PROJECT_ENDED">End Project</option>
                                                                    </select>

                                                                    {staged && staged.status !== (isScheduled ? 'SCHEDULED' : 'PENDING') && (
                                                                        <button
                                                                            onClick={() => handleConfirmAction(review.id)}
                                                                            className="bg-green-600 hover:bg-green-500 text-white p-2 rounded-lg shadow-lg shadow-green-500/20 transition-all font-black flex-shrink-0"
                                                                            title="Confirm Status Change"
                                                                        >
                                                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={4} d="M5 13l4 4L19 7" />
                                                                            </svg>
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            ) : (
                                                                (isPending || isScheduled) && (
                                                                    <div className="text-[10px] text-gray-700 dark:text-gray-400 font-bold uppercase tracking-tight bg-gray-200 dark:bg-gray-800 p-2 rounded-lg text-center">
                                                                        Lifecycle managed by primary
                                                                    </div>
                                                                )
                                                            )}

                                                            {/* Inline Inputs for Lifecycle actions */}
                                                            {currentStatus === 'SCHEDULED' && staged && (
                                                                <div className="animate-in slide-in-from-top-1 fade-in duration-200 bg-blue-50/70 dark:bg-blue-900/20 p-2.5 rounded-xl border border-blue-200 dark:border-blue-900/50 space-y-2">
                                                                    <div>
                                                                        <label className="text-[10px] font-black text-blue-600 dark:text-blue-400 uppercase mb-1 block">
                                                                            Review Date <span className="text-red-500">*</span>
                                                                        </label>
                                                                        <input
                                                                            type="date"
                                                                            required
                                                                            value={staged.date !== undefined ? staged.date : (review.scheduledDate ? safeFormatDate(review.scheduledDate, 'yyyy-MM-dd') || "" : "")}
                                                                            className="w-full text-xs font-bold border-2 border-blue-200 dark:border-blue-900/50 rounded-lg p-2 bg-white dark:bg-gray-900 text-blue-950 dark:text-blue-100 focus:border-blue-500 outline-none"
                                                                            onChange={(e) => handleStagedChange(review.id, { date: e.target.value })}
                                                                        />
                                                                    </div>
                                                                    <div>
                                                                        <label className="text-[10px] font-black text-blue-600 dark:text-blue-400 uppercase mb-1 block">
                                                                            Review Time (Teams / Outlook) <span className="text-red-500">*</span>
                                                                        </label>
                                                                        <input
                                                                            type="time"
                                                                            required
                                                                            value={staged.time !== undefined ? staged.time : (review.scheduledDate ? safeFormatDate(review.scheduledDate, 'HH:mm') || "" : "")}
                                                                            className="w-full text-xs font-bold border-2 border-blue-200 dark:border-blue-900/50 rounded-lg p-2 bg-white dark:bg-gray-900 text-blue-950 dark:text-blue-100 focus:border-blue-500 outline-none"
                                                                            onChange={(e) => handleStagedChange(review.id, { time: e.target.value })}
                                                                        />
                                                                        {!(staged.time !== undefined ? staged.time : (review.scheduledDate ? safeFormatDate(review.scheduledDate, 'HH:mm') : "")) && (
                                                                            <span className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold mt-1 block">
                                                                                Time is required so the Teams Join button displays properly
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                    <div>
                                                                        <label className="text-[10px] font-black text-blue-600 dark:text-blue-400 uppercase mb-1 flex items-center justify-between">
                                                                            <span>Teams / Meeting Link</span>
                                                                            <span className="text-[9px] text-gray-500 dark:text-gray-400 font-medium lowercase">Optional</span>
                                                                        </label>
                                                                        <input
                                                                            type="url"
                                                                            placeholder="https://teams.microsoft.com/l/meetup-join/..."
                                                                            value={staged.meetingLink !== undefined ? staged.meetingLink : (review.meetingLink || "")}
                                                                            className="w-full text-xs font-bold border-2 border-blue-200 dark:border-blue-900/50 rounded-lg p-2 bg-white dark:bg-gray-900 text-blue-950 dark:text-blue-100 focus:border-blue-500 outline-none placeholder:font-normal placeholder:text-gray-400"
                                                                            onChange={(e) => handleStagedChange(review.id, { meetingLink: e.target.value })}
                                                                        />
                                                                    </div>
                                                                </div>
                                                            )}
                                                            {['DEFERRED', 'ON_HOLD', 'PROJECT_ENDED'].includes(currentStatus) && staged && (
                                                                <div className="animate-in slide-in-from-top-1 fade-in duration-200">
                                                                    <label className="text-[10px] font-black text-amber-600 uppercase mb-1 block">Provide Reason</label>
                                                                    <textarea
                                                                        rows={2}
                                                                        placeholder="Explain the reason for this move..."
                                                                        className="w-full text-[10px] font-bold border-2 border-amber-200 dark:border-amber-900/50 rounded-xl p-2 bg-amber-100/30 dark:bg-amber-900/20 text-amber-950 dark:text-amber-100 focus:border-amber-500 outline-none"
                                                                        onChange={(e) => handleStagedChange(review.id, { reason: e.target.value })}
                                                                    />
                                                                </div>
                                                            )}

                                                            {/* Action buttons (Conduct or View) */}
                                                            {isScheduled && (
                                                                <div className="flex flex-col gap-2">
                                                                    <Link
                                                                        href={`/reviews/${review.id}/conduct`}
                                                                        className="bg-indigo-600 dark:bg-indigo-500 text-white px-4 py-2.5 rounded-xl font-black text-center text-xs hover:bg-indigo-700 dark:hover:bg-indigo-400 transition-all shadow-lg shadow-indigo-500/20 flex items-center justify-center gap-2"
                                                                    >
                                                                        <span>CONDUCT REVIEW</span>
                                                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                                                                        </svg>
                                                                    </Link>
                                                                    {review.meetingLink && (
                                                                        <a
                                                                            href={review.meetingLink}
                                                                            target="_blank"
                                                                            rel="noopener noreferrer"
                                                                            className="bg-purple-600 dark:bg-purple-500 text-white px-4 py-2 rounded-xl font-bold text-center text-xs hover:bg-purple-700 dark:hover:bg-purple-600 transition-all flex items-center justify-center gap-2 shadow-md shadow-purple-500/20"
                                                                        >
                                                                            <Video className="h-3.5 w-3.5" />
                                                                            <span>JOIN TEAMS</span>
                                                                        </a>
                                                                    )}
                                                            {review.scheduledDate && safeFormatDate(review.scheduledDate, 'MMM d, yyyy') && (
                                                                        <CalendarLinksDropdown
                                                                            reviewId={review.id}
                                                                            projectName={project.name}
                                                                            scheduledDate={review.scheduledDate}
                                                                            reviewerName={user.name}
                                                                            qaContactName={project.contactPerson?.name}
                                                                            leadName={project.lead?.name}
                                                                            meetingLink={review.meetingLink}
                                                                            attendees={[
                                                                                ...(user.email ? [{ name: user.name, email: user.email }] : []),
                                                                                ...(project.secondaryReviewer?.email ? [{ name: project.secondaryReviewer.name, email: project.secondaryReviewer.email }] : []),
                                                                                ...(project.contactPerson?.email ? [{ name: project.contactPerson.name, email: project.contactPerson.email }] : []),
                                                                                ...(project.lead?.email ? [{ name: project.lead.name, email: project.lead.email }] : [])
                                                                            ]}
                                                                        />
                                                                    )}
                                                                </div>
                                                            )}
                                                            {isPending && !staged?.status && (
                                                                <div className="bg-gray-200 dark:bg-gray-700/50 text-gray-500 dark:text-gray-400 px-4 py-2.5 rounded-xl font-black text-center text-xs flex items-center justify-center gap-2 cursor-not-allowed border-2 border-dashed border-gray-300 dark:border-gray-600">
                                                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                                                                    </svg>
                                                                    <span>AWAITING SCHEDULE</span>
                                                                </div>
                                                            )}
                                                            {isTerminal && (
                                                                <Link
                                                                    href={`/reviews/${review.id}/conduct`}
                                                                    className="text-indigo-600 dark:text-indigo-400 hover:text-indigo-900 font-black text-sm tracking-tight flex items-center gap-1 group justify-center"
                                                                >
                                                                    VIEW DETAILS
                                                                    <span className="group-hover:translate-x-1 transition-transform">→</span>
                                                                </Link>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

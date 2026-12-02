"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { TableSearch } from "@/components/TableSearch";
import { Filter, Eye, Calendar, Pencil, PlayCircle } from "lucide-react";
import { MonthYearPicker } from "@/components/MonthYearPicker";
import { format, isSameMonth, parseISO } from "date-fns";
import { Pagination } from "@/components/Pagination";
import { useTableSort } from "@/hooks/useTableSort";
import { useTableSearch } from "@/hooks/useTableSearch";
import { SortIcon } from "@/components/table/SortIcon";
import { ColumnFilter } from "@/components/table/ColumnFilter";
import { markReviewAsNotCompleted, triggerMonthlyReminders } from "@/app/actions/admin";
import { useAuth } from "@/context/AuthContext";
import { ConfirmationModal } from "@/components/ConfirmationModal";
import { Clock, Send, Bell, ChevronDown, Video } from "lucide-react";
import toast from "react-hot-toast";
import { CalendarLinksDropdown } from "@/components/CalendarLinksDropdown";

interface Review {
    id: string;
    status: string;
    submittedDate: string | null;
    scheduledDate: string | null;
    meetingLink?: string | null;
    project: {
        name: string;
        type?: string;
        reviewer?: {
            name: string;
        } | null;
        secondaryReviewer?: {
            name: string;
        } | null;
    };
    reviewer?: {
        name: string;
    } | null;
    secondaryReviewer?: {
        name: string;
    } | null;
    healthStatus: string | null;
    createdAt: string;
}

export function ReviewsTable({ reviews, initialType = 'ALL' }: { reviews: Review[], initialType?: 'ALL' | 'MANUAL' | 'AUTOMATION_WEB' | 'AUTOMATION_MOBILE' | 'API' | 'DESKTOP' }) {
    const { user, isManagement, isAdmin } = useAuth();
    const canMarkNotCompleted = isManagement;

    const [statusFilter, setStatusFilter] = useState<'ALL' | 'SUBMITTED' | 'PENDING' | 'SCHEDULED' | 'DEFERRED' | 'ON_HOLD' | 'PROJECT_ENDED' | 'NOT_COMPLETED'>('ALL');
    const [activeType, setActiveType] = useState<'ALL' | 'MANUAL' | 'AUTOMATION_WEB' | 'AUTOMATION_MOBILE' | 'API' | 'DESKTOP'>(initialType as any);

    const [notCompletedModal, setNotCompletedModal] = useState<{ isOpen: boolean; reviewId: string; projectName: string; reason: string }>({
        isOpen: false,
        reviewId: "",
        projectName: "",
        reason: ""
    });
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isSendingReminders, setIsSendingReminders] = useState(false);
    const [showReminderMenu, setShowReminderMenu] = useState(false);

    const handleSendReminders = async (type: "AUTO" | "SCHEDULING" | "SUBMISSION") => {
        setIsSendingReminders(true);
        setShowReminderMenu(false);
        const toastId = toast.loading("Sending monthly reminder emails...");
        try {
            const res = await triggerMonthlyReminders(type);
            if (res.success) {
                if (res.emailsSent === 0) {
                    toast.success("All reviews are up to date! No reminder emails needed.", { id: toastId });
                } else {
                    toast.success(`Successfully sent ${res.emailsSent} reminder email(s) & created ${res.notificationsCreated} notification(s)!`, { id: toastId, duration: 5000 });
                }
            } else {
                toast.error("Failed to send reminders", { id: toastId });
            }
        } catch (e: any) {
            toast.error(e.message || "Failed to trigger reminders", { id: toastId });
        } finally {
            setIsSendingReminders(false);
        }
    };

    const now = new Date();
    const [selectedMonth, setSelectedMonth] = useState(now.getMonth());
    const [selectedYear, setSelectedYear] = useState(now.getFullYear());
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 10;

    const baseFilteredReviews = useMemo(() => {
        return reviews.filter((review) => {
            const matchesStatus = statusFilter === 'ALL' || review.status === statusFilter;
            const matchesType = activeType === 'ALL' || review.project.type === activeType;
            const matchesDate = isSameMonth(parseISO(review.createdAt), new Date(selectedYear, selectedMonth));

            return matchesStatus && matchesType && matchesDate;
        });
    }, [reviews, statusFilter, activeType, selectedMonth, selectedYear]);

    // Apply column filters
    const { filteredData: columnFilteredReviews, searchFilters, handleSearch } = useTableSearch(baseFilteredReviews);

    // Apply sorting
    const { sortedData, sortConfig, handleSort } = useTableSort(columnFilteredReviews);

    const paginatedReviews = useMemo(() => {
        const start = (currentPage - 1) * itemsPerPage;
        return sortedData.slice(start, start + itemsPerPage);
    }, [sortedData, currentPage]);

    // Reset to page 1 when filters change
    useMemo(() => {
        setCurrentPage(1);
    }, [statusFilter, activeType, selectedMonth, selectedYear, searchFilters]);

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'SUBMITTED':
                return 'bg-green-100 text-green-800 border border-green-200 dark:bg-green-900 dark:text-green-200';
            case 'SCHEDULED':
                return 'bg-blue-100 text-blue-800 border border-blue-200 dark:bg-blue-900 dark:text-blue-200';
            case 'PENDING':
                return 'bg-yellow-100 text-yellow-800 border border-yellow-200 dark:bg-yellow-900 dark:text-yellow-200';
            case 'DEFERRED':
                return 'bg-red-100 text-red-800 border border-red-200 dark:bg-red-900 dark:text-red-200';
            case 'ON_HOLD':
                return 'bg-purple-100 text-purple-800 border border-purple-200 dark:bg-purple-900 dark:text-purple-200';
            case 'PROJECT_ENDED':
                return 'bg-gray-100 text-gray-800 border border-gray-200 dark:bg-gray-700 dark:text-gray-300';
            case 'NOT_COMPLETED':
                return 'bg-orange-100 text-orange-800 border border-orange-200 dark:bg-orange-900/40 dark:text-orange-200';
            default:
                return 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300';
        }
    };

    const handleMarkNotCompleted = async () => {
        if (!notCompletedModal.reason.trim()) {
            toast.error("Please provide a reason");
            return;
        }

        setIsSubmitting(true);
        try {
            await markReviewAsNotCompleted(notCompletedModal.reviewId, notCompletedModal.reason);
            toast.success("Review marked as not completed");
            setNotCompletedModal({ isOpen: false, reviewId: "", projectName: "", reason: "" });
        } catch (error: any) {
            toast.error(error.message || "Failed to update review");
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="space-y-6">
            <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow transition-colors duration-200">
                <div className="flex flex-col sm:flex-row justify-between items-center mb-6 gap-4">
                    <h2 className="text-xl font-semibold text-gray-700 dark:text-gray-200">
                        All Reviews ({columnFilteredReviews.length})
                    </h2>
                    <div className="flex flex-wrap items-center gap-4 w-full sm:w-auto">
                        {/* Type Filter Toggle */}
                        <div className="overflow-x-auto md:overflow-visible [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] w-full sm:w-auto">
                            <div className="flex bg-gray-100 dark:bg-gray-700 p-1 rounded-lg w-max">
                                {(['ALL', 'MANUAL', 'AUTOMATION_WEB', 'AUTOMATION_MOBILE', 'API', 'DESKTOP'] as const).map((type) => (
                                    <button
                                        key={type}
                                        onClick={() => setActiveType(type)}
                                        className={`px-3 py-1 text-xs font-bold rounded-md transition-all whitespace-nowrap ${activeType === type
                                            ? 'bg-white dark:bg-gray-600 text-indigo-600 dark:text-indigo-400 shadow-sm'
                                            : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                                            }`}
                                    >
                                        {type === 'AUTOMATION_WEB' ? 'WEB AUTO' :
                                            type === 'AUTOMATION_MOBILE' ? 'MOB AUTO' :
                                                type === 'API' ? 'API AUTO' :
                                                    type}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Date Picker */}
                        <MonthYearPicker
                            selectedMonth={selectedMonth}
                            selectedYear={selectedYear}
                            onChange={(m, y) => {
                                setSelectedMonth(m);
                                setSelectedYear(y);
                            }}
                        />

                        <div className="flex items-center gap-2">
                            <Filter className="h-4 w-4 text-gray-500" />
                            <select
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value as any)}
                                className="text-sm border-gray-300 rounded-md shadow-sm focus:border-indigo-300 focus:ring focus:ring-indigo-200 focus:ring-opacity-50 text-gray-900 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                            >
                                <option value="ALL">All Statuses</option>
                                <option value="SUBMITTED">Submitted</option>
                                <option value="PENDING">Pending</option>
                                <option value="SCHEDULED">Scheduled</option>
                                <option value="DEFERRED">Deferred</option>
                                <option value="ON_HOLD">On Hold</option>
                                <option value="PROJECT_ENDED">Project Ended</option>
                                <option value="NOT_COMPLETED">Not Completed</option>
                            </select>
                        </div>

                        {/* Send Reminders Button (Management only) */}
                        {isManagement && (
                            <div className="relative">
                                <button
                                    type="button"
                                    onClick={() => setShowReminderMenu(!showReminderMenu)}
                                    disabled={isSendingReminders}
                                    className="flex items-center gap-2 px-3 py-2 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-900/30 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 rounded-lg text-xs font-bold transition-all shadow-sm disabled:opacity-50"
                                >
                                    <Bell className="h-3.5 w-3.5" />
                                    <span>{isSendingReminders ? "Sending..." : "Send Reminders"}</span>
                                    <ChevronDown className="h-3 w-3" />
                                </button>

                                {showReminderMenu && (
                                    <>
                                        <div
                                            className="fixed inset-0 z-10"
                                            onClick={() => setShowReminderMenu(false)}
                                        />
                                        <div className="absolute right-0 mt-2 w-72 bg-white dark:bg-gray-800 rounded-xl shadow-xl border border-gray-200 dark:border-gray-700 py-2 z-20 animate-in fade-in zoom-in-95 duration-100">
                                            <div className="px-3 py-1.5 border-b border-gray-100 dark:border-gray-700 text-[10px] font-black uppercase tracking-wider text-gray-400">
                                                Monthly Email & Bell Reminders
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => handleSendReminders("AUTO")}
                                                className="w-full text-left px-4 py-2.5 hover:bg-indigo-50 dark:hover:bg-gray-700 text-xs font-medium text-gray-800 dark:text-gray-200 flex flex-col gap-0.5"
                                            >
                                                <span className="font-bold flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400">
                                                    <span>⚡</span> Auto (Current Month Stage)
                                                </span>
                                                <span className="text-[11px] text-gray-500 dark:text-gray-400">
                                                    10th+ sends not-scheduled, 20th+ sends not-conducted
                                                </span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleSendReminders("SCHEDULING")}
                                                className="w-full text-left px-4 py-2.5 hover:bg-amber-50 dark:hover:bg-gray-700 text-xs font-medium text-gray-800 dark:text-gray-200 flex flex-col gap-0.5 border-t border-gray-100 dark:border-gray-700"
                                            >
                                                <span className="font-bold flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                                                    <span>📅</span> Schedule Reminders (10th Deadline)
                                                </span>
                                                <span className="text-[11px] text-gray-500 dark:text-gray-400">
                                                    Email reviewers with reviews still unscheduled
                                                </span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleSendReminders("SUBMISSION")}
                                                className="w-full text-left px-4 py-2.5 hover:bg-red-50 dark:hover:bg-gray-700 text-xs font-medium text-gray-800 dark:text-gray-200 flex flex-col gap-0.5 border-t border-gray-100 dark:border-gray-700"
                                            >
                                                <span className="font-bold flex items-center gap-1.5 text-red-600 dark:text-red-400">
                                                    <span>🚨</span> Conduct/Submit Reminders (20th Deadline)
                                                </span>
                                                <span className="text-[11px] text-gray-500 dark:text-gray-400">
                                                    Email reviewers with reviews still unconducted
                                                </span>
                                            </button>
                                        </div>
                                    </>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                {/* Removed global search in favor of column inputs */}

                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                        <thead className="bg-gray-50 dark:bg-gray-700">
                            <tr>
                                <th
                                    className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-600"
                                    onClick={() => handleSort('project.name')}
                                >
                                    <div className="flex items-center">
                                        Project <SortIcon direction={sortConfig.key === 'project.name' ? sortConfig.direction : null} active={sortConfig.key === 'project.name'} />
                                    </div>
                                </th>
                                <th
                                    className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-600"
                                    onClick={() => handleSort('reviewer.name')}
                                >
                                    <div className="flex items-center">
                                        Reviewer (P) <SortIcon direction={sortConfig.key === 'reviewer.name' ? sortConfig.direction : null} active={sortConfig.key === 'reviewer.name'} />
                                    </div>
                                </th>
                                <th
                                    className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-600"
                                    onClick={() => handleSort('secondaryReviewer.name')}
                                >
                                    <div className="flex items-center">
                                        Reviewer (S) <SortIcon direction={sortConfig.key === 'secondaryReviewer.name' ? sortConfig.direction : null} active={sortConfig.key === 'secondaryReviewer.name'} />
                                    </div>
                                </th>
                                <th
                                    className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-600"
                                    onClick={() => handleSort('healthStatus')}
                                >
                                    <div className="flex items-center">
                                        Health <SortIcon direction={sortConfig.key === 'healthStatus' ? sortConfig.direction : null} active={sortConfig.key === 'healthStatus'} />
                                    </div>
                                </th>
                                <th
                                    className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-600"
                                    onClick={() => handleSort('status')}
                                >
                                    <div className="flex items-center">
                                        Status <SortIcon direction={sortConfig.key === 'status' ? sortConfig.direction : null} active={sortConfig.key === 'status'} />
                                    </div>
                                </th>
                                <th
                                    className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-600"
                                    onClick={() => handleSort('createdAt')}
                                >
                                    <div className="flex items-center">
                                        Date <SortIcon direction={sortConfig.key === 'createdAt' ? sortConfig.direction : null} active={sortConfig.key === 'createdAt'} />
                                    </div>
                                </th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Actions</th>
                            </tr>
                            {/* Search Row */}
                            <tr className="bg-gray-50 dark:bg-gray-700">
                                <th className="px-6 py-2">
                                    <ColumnFilter value={searchFilters['project.name']} onChange={(val) => handleSearch('project.name', val)} placeholder="Search..." />
                                </th>
                                <th className="px-6 py-2">
                                    <ColumnFilter value={searchFilters['reviewer.name']} onChange={(val) => handleSearch('reviewer.name', val)} placeholder="Search..." />
                                </th>
                                <th className="px-6 py-2">
                                    <ColumnFilter value={searchFilters['secondaryReviewer.name']} onChange={(val) => handleSearch('secondaryReviewer.name', val)} placeholder="Search..." />
                                </th>
                                <th className="px-6 py-2">
                                    <ColumnFilter value={searchFilters['healthStatus']} onChange={(val) => handleSearch('healthStatus', val)} placeholder="Search..." />
                                </th>
                                <th className="px-6 py-2">
                                    <ColumnFilter value={searchFilters['status']} onChange={(val) => handleSearch('status', val)} placeholder="Search..." />
                                </th>
                                <th className="px-6 py-2">
                                    {/* Date search is complex, skipping strict input for now or could use a date string match */}
                                </th>
                                <th className="px-6 py-2"></th>
                            </tr>
                        </thead>
                        <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                            {paginatedReviews.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="px-6 py-12 text-center text-gray-500 dark:text-gray-400 text-lg">
                                        No reviews found matching your criteria
                                    </td>
                                </tr>
                            ) : (
                                paginatedReviews.map((review) => (
                                    <tr key={review.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">
                                            {review.project.name}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                                            {(review.status !== 'SUBMITTED' ? review.project?.reviewer?.name : null) || review.reviewer?.name || review.project?.reviewer?.name || '-'}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                                            {(review.status !== 'SUBMITTED' ? review.project?.secondaryReviewer?.name : null) || review.secondaryReviewer?.name || review.project?.secondaryReviewer?.name || '-'}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm">
                                            <span className={`px-2 inline-flex text-xs leading-5 font-bold rounded-full uppercase tracking-tight ${review.status !== 'SUBMITTED' ? 'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400' :
                                                review.healthStatus === 'On Track' ? 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400' :
                                                    review.healthStatus === 'Slightly Challenged' ? 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400' :
                                                        review.healthStatus === 'Extremely Challenged' || review.healthStatus === 'Critical' ? 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400' :
                                                            review.healthStatus === 'Deferred' ? 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400' :
                                                                'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300'
                                                }`}>
                                                {review.status !== 'SUBMITTED' ? '-' : (review.healthStatus || 'N/A')}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm">
                                            <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${review.status === 'SUBMITTED' ? 'bg-green-100 text-green-800 border border-green-200 dark:bg-green-900 dark:text-green-200' :
                                                review.status === 'SCHEDULED' ? 'bg-blue-100 text-blue-800 border border-blue-200 dark:bg-blue-900 dark:text-blue-200' :
                                                    review.status === 'PENDING' ? 'bg-yellow-100 text-yellow-800 border border-yellow-200 dark:bg-yellow-900 dark:text-yellow-200' :
                                                        review.status === 'DEFERRED' ? 'bg-red-100 text-red-800 border border-red-200 dark:bg-red-900 dark:text-red-200' :
                                                            review.status === 'ON_HOLD' ? 'bg-purple-100 text-purple-800 border border-purple-200 dark:bg-purple-900 dark:text-purple-200' :
                                                                review.status === 'PROJECT_ENDED' ? 'bg-gray-100 text-gray-800 border border-gray-200 dark:bg-gray-700 dark:text-gray-300' :
                                                                    'bg-gray-100 text-gray-800 border border-gray-200 dark:bg-gray-700 dark:text-gray-300'
                                                }`}>
                                                {review.status}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                                            {review.status === 'SUBMITTED' ? (
                                                <div className="flex flex-col gap-1">
                                                    {review.scheduledDate && (
                                                        <span title="Scheduled Date & Time" className="flex items-center gap-1 text-[10px] text-gray-400">
                                                            <Calendar className="h-3 w-3" />
                                                            {format(new Date(review.scheduledDate), 'MMM d, yyyy')} ({format(new Date(review.scheduledDate), 'h:mm a')})
                                                        </span>
                                                    )}
                                                    {review.submittedDate && (
                                                        <span title="Submitted Date" className="font-medium text-gray-900 dark:text-gray-200">
                                                            {format(new Date(review.submittedDate), 'MMM d, yyyy')}
                                                        </span>
                                                    )}
                                                </div>
                                            ) : review.status === 'SCHEDULED' && review.scheduledDate ? (
                                                <div title="Scheduled Date & Time" className="flex flex-col">
                                                    <span className="flex items-center gap-1 font-medium text-gray-900 dark:text-gray-200">
                                                        <Calendar className="h-3.5 w-3.5 text-blue-500" />
                                                        {format(new Date(review.scheduledDate), 'MMM d, yyyy')}
                                                    </span>
                                                    <span className="text-[11px] text-blue-600 dark:text-blue-400 font-semibold ml-4">
                                                        {format(new Date(review.scheduledDate), 'h:mm a')}
                                                    </span>
                                                </div>
                                            ) : (
                                                <span className="text-gray-400">-</span>
                                            )}
                                        </td>
                                         <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                                            <div className="flex items-center gap-4">
                                                {isManagement && (
                                                    <Link
                                                        href={`/admin/reviews/${review.id}`}
                                                        className="text-indigo-600 dark:text-indigo-400 hover:text-indigo-900 dark:hover:text-indigo-300 inline-flex items-center gap-1"
                                                    >
                                                        <Pencil className="h-4 w-4" />
                                                        Manage
                                                    </Link>
                                                )}
                                                {(review.status === 'SCHEDULED' || review.status === 'PENDING') && (
                                                    <Link
                                                        href={`/reviews/${review.id}/conduct`}
                                                        className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-900 dark:hover:text-emerald-300 inline-flex items-center gap-1 font-semibold"
                                                        title="Conduct this review"
                                                    >
                                                        <PlayCircle className="h-4 w-4" />
                                                        Conduct
                                                    </Link>
                                                )}
                                                {review.status === 'SCHEDULED' && review.scheduledDate && (
                                                    <>
                                                        {review.meetingLink && (
                                                            <a
                                                                href={review.meetingLink}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="text-purple-600 dark:text-purple-400 hover:text-purple-900 dark:hover:text-purple-300 inline-flex items-center gap-1 font-semibold text-xs"
                                                                title="Join Microsoft Teams meeting"
                                                            >
                                                                <Video className="h-4 w-4" />
                                                                Teams
                                                            </a>
                                                        )}
                                                        <CalendarLinksDropdown
                                                            reviewId={review.id}
                                                            projectName={review.project.name}
                                                            scheduledDate={review.scheduledDate}
                                                            reviewerName={review.reviewer?.name || review.project.reviewer?.name}
                                                            meetingLink={review.meetingLink || undefined}
                                                            attendees={[]}
                                                        />
                                                    </>
                                                )}
                                                {review.status === 'SUBMITTED' && (
                                                    <Link
                                                        href={`/reviews/${review.id}/view`}
                                                        className="text-blue-600 dark:text-blue-400 hover:text-blue-900 dark:hover:text-blue-300 inline-flex items-center gap-1"
                                                        title="View submitted review"
                                                    >
                                                        <Eye className="h-4 w-4" />
                                                        View
                                                    </Link>
                                                )}
                                                {canMarkNotCompleted && (review.status === 'PENDING' || review.status === 'SCHEDULED') && (
                                                    <button
                                                        onClick={() => setNotCompletedModal({ isOpen: true, reviewId: review.id, projectName: review.project.name, reason: "" })}
                                                        className="text-orange-600 dark:text-orange-400 hover:text-orange-900 dark:hover:text-orange-300 inline-flex items-center gap-1"
                                                        title="Mark as Not Completed on Time"
                                                    >
                                                        <Clock className="h-4 w-4" />
                                                        Mark Overdue
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                    <Pagination
                        totalItems={sortedData.length}
                        itemsPerPage={itemsPerPage}
                        currentPage={currentPage}
                        onPageChange={setCurrentPage}
                    />
                </div>
            </div>

            {/* Not Completed Reason Modal */}
            <ConfirmationModal
                isOpen={notCompletedModal.isOpen}
                title="Mark Review as Not Completed"
                message={`Please provide a reason why the review for "${notCompletedModal.projectName}" was not completed on time. This will lock the review and prevent further submissions.`}
                onConfirm={handleMarkNotCompleted}
                onCancel={() => setNotCompletedModal({ ...notCompletedModal, isOpen: false })}
                confirmText={isSubmitting ? "Updating..." : "Confirm Overdue"}
                confirmButtonClass="bg-orange-600 hover:bg-orange-700 focus:ring-orange-500"
            >
                <div className="mt-4">
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                        Reason for Non-Completion
                    </label>
                    <textarea
                        className="w-full border border-gray-300 dark:border-gray-600 rounded-md p-2 text-gray-900 dark:text-white dark:bg-gray-700 focus:ring-indigo-500 focus:border-indigo-500"
                        rows={3}
                        placeholder="e.g., Reviewer unavailable, Project access issues..."
                        value={notCompletedModal.reason}
                        onChange={(e) => setNotCompletedModal({ ...notCompletedModal, reason: e.target.value })}
                        disabled={isSubmitting}
                    />
                </div>
            </ConfirmationModal>
        </div>
    );
}

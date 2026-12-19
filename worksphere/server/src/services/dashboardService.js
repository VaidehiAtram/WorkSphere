const taskStatuses = ["todo", "in_progress", "in_review", "blocked", "done", "cancelled"];
const terminalStatuses = ["done", "cancelled"];
const previewLimit = 6;

const idString = (value) => String(value?._id ?? value);

const utcDay = (date) => {
  const day = new Date(date);
  day.setUTCHours(0, 0, 0, 0);
  return day;
};

const breakdown = (rows = []) => Object.fromEntries(
  taskStatuses.map((status) => [status, rows.find((row) => row._id === status)?.count ?? 0])
);

const completion = (row = {}) => ({
  eligible: row.eligible ?? 0,
  completed: row.completed ?? 0,
  percentage: row.eligible ? Math.round((row.completed / row.eligible) * 1000) / 10 : 0
});

const createDashboardService = ({ UserModel, DepartmentModel, TeamModel, ProjectModel, TaskModel }) => {
  const activeWorkPipeline = (requester, today) => {
    const taskMatch = { isActive: true };
    if (requester.role === "employee") taskMatch.assigneeId = requester._id ?? requester.id;

    return [
      { $match: taskMatch },
      {
        $lookup: {
          from: ProjectModel.collection.name,
          let: { projectId: "$projectId" },
          pipeline: [
            {
              $match: {
                isActive: true,
                ...(requester.role === "manager" ? { managerId: requester._id ?? requester.id } : {}),
                $expr: { $eq: ["$_id", "$$projectId"] }
              }
            },
            { $project: { name: 1, managerId: 1, teamId: 1, departmentId: 1, status: 1, dueDate: 1 } }
          ],
          as: "project"
        }
      },
      { $unwind: "$project" },
      {
        $lookup: {
          from: TeamModel.collection.name,
          let: { teamId: "$project.teamId", departmentId: "$project.departmentId" },
          pipeline: [
            {
              $match: {
                isActive: true,
                ...(requester.role === "employee" ? { memberIds: requester._id ?? requester.id } : {}),
                $expr: {
                  $and: [
                    { $eq: ["$_id", "$$teamId"] },
                    { $eq: ["$departmentId", "$$departmentId"] }
                  ]
                }
              }
            },
            { $project: { name: 1, managerId: 1, memberIds: 1 } }
          ],
          as: "team"
        }
      },
      { $unwind: "$team" },
      {
        $lookup: {
          from: UserModel.collection.name,
          let: { assigneeId: "$assigneeId" },
          pipeline: [
            {
              $match: {
                isActive: true,
                role: "employee",
                $expr: { $eq: ["$_id", "$$assigneeId"] }
              }
            },
            { $project: { name: 1 } }
          ],
          as: "assignee"
        }
      },
      { $unwind: "$assignee" },
      {
        $set: {
          projectName: "$project.name",
          projectId: "$project._id",
          teamName: "$team.name",
          assigneeName: "$assignee.name",
          isOverdue: {
            $and: [
              { $lt: ["$dueDate", today] },
              { $not: [{ $in: ["$status", terminalStatuses] }] }
            ]
          }
        }
      }
    ];
  };

  const taskFacets = (requester, today, nextWeek) => [
    ...activeWorkPipeline(requester, today),
    {
      $facet: {
        statuses: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
        completion: [
          { $match: { status: { $ne: "cancelled" } } },
          {
            $group: {
              _id: null,
              eligible: { $sum: 1 },
              completed: { $sum: { $cond: [{ $eq: ["$status", "done"] }, 1, 0] } }
            }
          }
        ],
        overdueCount: [{ $match: { isOverdue: true } }, { $count: "count" }],
        overdue: [
          { $match: { isOverdue: true } },
          { $sort: { dueDate: 1, _id: 1 } },
          { $limit: previewLimit },
          { $project: { title: 1, status: 1, priority: 1, dueDate: 1, projectId: 1, projectName: 1, assigneeId: 1, assigneeName: 1 } }
        ],
        upcoming: [
          { $match: { dueDate: { $gte: today, $lt: nextWeek }, status: { $nin: terminalStatuses } } },
          { $sort: { dueDate: 1, _id: 1 } },
          { $limit: previewLimit },
          { $project: { title: 1, status: 1, priority: 1, dueDate: 1, projectId: 1, projectName: 1, assigneeId: 1, assigneeName: 1 } }
        ],
        review: [
          { $match: { status: "in_review" } },
          { $sort: { updatedAt: -1, _id: 1 } },
          { $limit: previewLimit },
          { $project: { title: 1, status: 1, priority: 1, dueDate: 1, projectId: 1, projectName: 1, assigneeId: 1, assigneeName: 1 } }
        ],
        workload: [
          { $match: { status: { $nin: terminalStatuses } } },
          { $group: { _id: "$assigneeId", name: { $first: "$assigneeName" }, taskCount: { $sum: 1 } } },
          { $sort: { taskCount: -1, name: 1, _id: 1 } },
          { $limit: previewLimit }
        ],
        assigned: [
          { $sort: { dueDate: 1, _id: 1 } },
          { $limit: previewLimit },
          { $project: { title: 1, status: 1, priority: 1, dueDate: 1, projectId: 1, projectName: 1, isOverdue: 1 } }
        ]
      }
    }
  ];

  const mapTask = (task) => ({
    id: idString(task._id),
    title: task.title,
    status: task.status,
    priority: task.priority,
    dueDate: task.dueDate,
    project: { id: idString(task.projectId), name: task.projectName },
    ...(task.assigneeId ? { assignee: { id: idString(task.assigneeId), name: task.assigneeName } } : {}),
    ...(task.isOverdue !== undefined ? { isOverdue: task.isOverdue } : {})
  });

  const getAdminDashboard = async (today, nextWeek) => {
    const [activeUsers, activeDepartments, activeTeams, projectRows, taskRows] = await Promise.all([
      UserModel.countDocuments({ isActive: true }),
      DepartmentModel.countDocuments({ isActive: true }),
      TeamModel.countDocuments({ isActive: true }),
      ProjectModel.aggregate([
        { $match: { isActive: true } },
        { $group: { _id: "$status", count: { $sum: 1 } } }
      ]),
      TaskModel.aggregate([
        ...activeWorkPipeline({ role: "admin" }, today),
        {
          $facet: {
            statuses: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
            completion: [
              { $match: { status: { $ne: "cancelled" } } },
              { $group: { _id: null, eligible: { $sum: 1 }, completed: { $sum: { $cond: [{ $eq: ["$status", "done"] }, 1, 0] } } } }
            ],
            overdueCount: [{ $match: { isOverdue: true } }, { $count: "count" }],
            overdue: [
              { $match: { isOverdue: true } },
              { $sort: { dueDate: 1, _id: 1 } },
              { $limit: previewLimit },
              { $project: { title: 1, status: 1, priority: 1, dueDate: 1, projectId: 1, projectName: 1, assigneeId: 1, assigneeName: 1 } }
            ]
          }
        }
      ])
    ]);
    const tasks = taskRows[0] ?? {};
    const taskCompletion = completion(tasks.completion?.[0]);
    return {
      role: "admin",
      metrics: {
        activeUsers,
        activeDepartments,
        activeTeams,
        activeProjects: projectRows.reduce((total, row) => total + row.count, 0),
        activeTasks: Object.values(breakdown(tasks.statuses)).reduce((total, count) => total + count, 0),
        completionPercent: taskCompletion.percentage,
        overdueTasks: tasks.overdueCount?.[0]?.count ?? 0
      },
      projectStatusBreakdown: Object.fromEntries(projectRows.map(({ _id, count }) => [_id, count])),
      taskStatusBreakdown: breakdown(tasks.statuses),
      overdue: (tasks.overdue ?? []).map(mapTask)
    };
  };

  const getManagerProjects = async (managerId) => {
    const rows = await ProjectModel.aggregate([
      { $match: { managerId, isActive: true } },
      {
        $lookup: {
          from: TeamModel.collection.name,
          let: { teamId: "$teamId", departmentId: "$departmentId" },
          pipeline: [
            {
              $match: {
                isActive: true,
                $expr: { $and: [{ $eq: ["$_id", "$$teamId"] }, { $eq: ["$departmentId", "$$departmentId"] }] }
              }
            }
          ],
          as: "team"
        }
      },
      { $match: { "team.0": { $exists: true } } },
      { $sort: { dueDate: 1, _id: 1 } },
      {
        $facet: {
          total: [{ $count: "count" }],
          projects: [
            { $limit: previewLimit },
            {
              $lookup: {
                from: TaskModel.collection.name,
                let: { projectId: "$_id" },
                pipeline: [
                  {
                    $match: {
                      isActive: true,
                      status: { $ne: "cancelled" },
                      $expr: { $eq: ["$projectId", "$$projectId"] }
                    }
                  },
                  {
                    $group: {
                      _id: null,
                      total: { $sum: 1 },
                      completed: { $sum: { $cond: [{ $eq: ["$status", "done"] }, 1, 0] } }
                    }
                  }
                ],
                as: "taskSummary"
              }
            },
            { $set: { taskSummary: { $ifNull: [{ $arrayElemAt: ["$taskSummary", 0] }, { total: 0, completed: 0 }] } } },
            {
              $project: {
                name: 1,
                status: 1,
                dueDate: 1,
                totalTasks: "$taskSummary.total",
                completedTasks: "$taskSummary.completed",
                completionPercent: {
                  $cond: [
                    { $gt: ["$taskSummary.total", 0] },
                    { $round: [{ $multiply: [{ $divide: ["$taskSummary.completed", "$taskSummary.total"] }, 100] }, 1] },
                    0
                  ]
                }
              }
            }
          ]
        }
      }
    ]);
    const result = rows[0] ?? {};
    return {
      total: result.total?.[0]?.count ?? 0,
      projects: (result.projects ?? []).map((project) => ({ ...project, id: idString(project._id) }))
    };
  };

  const getScopedDashboard = async (requester, today, nextWeek) => {
    const [taskRows, projects] = await Promise.all([
      TaskModel.aggregate(taskFacets(requester, today, nextWeek)),
      requester.role === "manager"
        ? getManagerProjects(requester._id ?? requester.id)
        : Promise.resolve(null)
    ]);
    const result = taskRows[0] ?? {};
    const taskCompletion = completion(result.completion?.[0]);
    const statusCounts = breakdown(result.statuses);
    const metrics = {
      activeTasks: Object.values(statusCounts).reduce((total, count) => total + count, 0),
      pendingTasks: statusCounts.todo,
      inProgressTasks: statusCounts.in_progress,
      inReviewTasks: statusCounts.in_review,
      completedTasks: statusCounts.done,
      completionPercent: taskCompletion.percentage,
      overdueTasks: result.overdueCount?.[0]?.count ?? 0
    };
    const dashboard = {
      role: requester.role,
      metrics,
      taskStatusBreakdown: statusCounts,
      overdue: (result.overdue ?? []).map(mapTask),
      upcomingDeadlines: (result.upcoming ?? []).map(mapTask)
    };

    if (requester.role === "manager") {
      dashboard.metrics.activeProjects = projects.total;
      dashboard.projects = projects.projects.map((project) => ({
        ...project,
        id: project.id,
        completionPercent: project.completionPercent ?? 0
      }));
      dashboard.workload = result.workload ?? [];
      dashboard.reviewTasks = (result.review ?? []).map(mapTask);
    } else {
      dashboard.myTasks = (result.assigned ?? []).map(mapTask);
    }
    return dashboard;
  };

  return {
    async get(requester) {
      const today = utcDay(new Date());
      const nextWeek = new Date(today);
      nextWeek.setUTCDate(nextWeek.getUTCDate() + 8);
      if (requester.role === "admin") return getAdminDashboard(today, nextWeek);
      return getScopedDashboard(requester, today, nextWeek);
    }
  };
};

export default createDashboardService;

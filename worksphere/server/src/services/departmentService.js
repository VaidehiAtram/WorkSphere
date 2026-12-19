import AppError from "../utils/AppError.js";
import withTransaction from "./withTransaction.js";

const idString = (value) => String(value?._id ?? value);
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const toSafeDepartment = (department) => ({
  id: idString(department._id ?? department.id),
  name: department.name,
  description: department.description,
  isActive: department.isActive,
  createdBy: idString(department.createdBy),
  createdAt: department.createdAt,
  updatedAt: department.updatedAt
});

const createDepartmentService = ({ DepartmentModel, TeamModel, ProjectModel }) => {
  const scopedDepartmentIds = async (user) => {
    const userId = idString(user._id ?? user.id);
    const teams = await TeamModel.find({
      isActive: true,
      $or: [{ managerId: userId }, { memberIds: userId }]
    })
      .select("departmentId")
      .lean();
    return [...new Set(teams.map((team) => idString(team.departmentId)))];
  };

  const updateDepartmentInTransaction = (id, changes) =>
    withTransaction(DepartmentModel, async (session) => {
      const department = await DepartmentModel.findById(id).session(session);
      if (!department) {
        throw new AppError(404, "Department not found", "DEPARTMENT_NOT_FOUND");
      }

      if (changes.isActive === false) {
        if (ProjectModel) {
          const activeProjects = await ProjectModel.find({
            departmentId: id,
            isActive: true
          })
            .select("name")
            .session(session)
            .lean();
          if (activeProjects.length) {
            throw new AppError(
              409,
              "Archive or move active projects before archiving this department",
              "ACTIVE_PROJECTS_EXIST",
              { projects: activeProjects.map((project) => project.name) }
            );
          }
        }
        const activeTeams = await TeamModel.find({
          departmentId: id,
          isActive: true
        })
          .select("name")
          .session(session)
          .lean();
        if (activeTeams.length) {
          throw new AppError(
            409,
            "Archive or move active teams before archiving this department",
            "ACTIVE_TEAMS_EXIST",
            { teams: activeTeams.map((team) => team.name) }
          );
        }
      }

      await DepartmentModel.updateOne(
        { _id: id },
        { $inc: { organizationVersion: 1 } },
        { session }
      );
      Object.assign(department, changes);
      return department.save({ session });
    });

  return {
    async list(requester, filters) {
      const query = {};
      if (requester.role !== "admin") {
        query._id = { $in: await scopedDepartmentIds(requester) };
      }
      if (filters.status) query.isActive = filters.status === "active";
      if (filters.search) {
        query.name = new RegExp(escapeRegex(filters.search), "i");
      }

      const [total, departments] = await Promise.all([
        DepartmentModel.countDocuments(query),
        DepartmentModel.find(query)
          .select("name description isActive createdBy createdAt updatedAt")
          .sort({ name: 1, _id: 1 })
          .skip((filters.page - 1) * filters.limit)
          .limit(filters.limit)
          .lean()
      ]);
      return {
        departments: departments.map(toSafeDepartment),
        pagination: {
          page: filters.page,
          limit: filters.limit,
          total,
          totalPages: Math.ceil(total / filters.limit)
        }
      };
    },

    async getById(requester, id) {
      const department = await DepartmentModel.findById(id)
        .select("name description isActive createdBy createdAt updatedAt")
        .lean();
      if (!department) {
        throw new AppError(404, "Department not found", "DEPARTMENT_NOT_FOUND");
      }
      if (
        requester.role !== "admin" &&
        !(await scopedDepartmentIds(requester)).includes(idString(department._id))
      ) {
        throw new AppError(404, "Department not found", "DEPARTMENT_NOT_FOUND");
      }
      return toSafeDepartment(department);
    },

    async create(input, createdBy) {
      try {
        const department = await DepartmentModel.create({
          name: input.name,
          description: input.description ?? "",
          createdBy
        });
        return toSafeDepartment(department);
      } catch (error) {
        if (error?.code === 11000) {
          throw new AppError(409, "A department with this name already exists", "DEPARTMENT_EXISTS");
        }
        throw error;
      }
    },

    async update(id, changes) {
      try {
        if (Object.hasOwn(changes, "isActive")) {
          return toSafeDepartment(await updateDepartmentInTransaction(id, changes));
        }

        const department = await DepartmentModel.findById(id);
        if (!department) {
          throw new AppError(404, "Department not found", "DEPARTMENT_NOT_FOUND");
        }
        Object.assign(department, changes);
        return toSafeDepartment(await department.save());
      } catch (error) {
        if (error?.code === 11000) {
          throw new AppError(409, "A department with this name already exists", "DEPARTMENT_EXISTS");
        }
        throw error;
      }
    },

    async archive(id) {
      return this.update(id, { isActive: false });
    }
  };
};

export default createDepartmentService;

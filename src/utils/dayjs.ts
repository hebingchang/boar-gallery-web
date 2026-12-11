import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";

// utcOffset() comes from the utc plugin
dayjs.extend(utc);

export default dayjs;
